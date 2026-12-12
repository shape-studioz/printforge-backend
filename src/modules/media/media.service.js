/**
 * The three-step upload.
 *
 *   1. POST /media/uploads          → a `pending` row and a signed PUT URL
 *   2. the client PUTs the bytes straight to Google Cloud Storage
 *   3. POST /media/uploads/:id/commit → the server checks the object really landed
 *
 * Step 3 is not a formality. Without it, a client that is told "you may upload 2 MB of
 * JPEG" can simply not upload, or upload something else, and a post would end up
 * referencing an object that is not there. The commit re-reads the object's real size
 * and content type from the bucket and refuses anything that does not match what was
 * signed for.
 */
import { randomUUID } from 'node:crypto';
import { mediaDb } from './media.db.js';
import { serialiseMedia, VIDEO_TYPES } from './media.schema.js';
import * as gcs from '../../shared/storage/gcs.js';
import config from '../../config/index.js';
import {
  NotFoundError,
  ForbiddenError,
  BadRequestError,
  ConflictError,
  ServiceUnavailableError,
} from '../../shared/errors/index.js';
import { createLogger } from '../../shared/logger/index.js';

const log = createLogger('media');

/** A busy person posting photos, not a script filling a bucket. */
const MAX_UPLOADS_PER_HOUR = 120;

const EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
};

/**
 * Object paths are generated, never taken from the client.
 *
 * A client-supplied name is a path-traversal and an overwrite primitive at once, and
 * the original file name is not worth either. The date prefix keeps the bucket
 * browsable and makes a lifecycle rule by age trivial to write.
 */
function buildObjectPath({ kind, ownerId, contentType }) {
  const now = new Date();
  const datePart = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${String(now.getUTCDate()).padStart(2, '0')}`;
  const extension = EXTENSIONS[contentType] ?? 'bin';
  return `${kind}/${datePart}/${ownerId}/${randomUUID()}.${extension}`;
}

export function makeMediaService({ db = mediaDb, storage = gcs } = {}) {
  return {
    async createUpload({ ownerId, kind, contentType, sizeBytes }) {
      if (!storage.isConfigured()) {
        throw new ServiceUnavailableError('File uploads are not configured on this server.', 'STORAGE_NOT_CONFIGURED');
      }

      const recent = await db.countRecentUploads(ownerId, 60);
      if (recent >= MAX_UPLOADS_PER_HOUR) {
        throw new ConflictError('You have started a lot of uploads recently. Try again later.', 'UPLOAD_QUOTA_REACHED');
      }

      const objectPath = buildObjectPath({ kind, ownerId, contentType });
      const isVideo = VIDEO_TYPES.includes(contentType);
      const maxBytes = isVideo ? config.storage.maxVideoBytes : config.storage.maxImageBytes;

      // Sign first, insert second. If signing fails there is no orphan `pending` row for
      // the sweeper to clean up later; if the insert fails, the URL is never returned, so
      // nobody can write to the object it would have authorised.
      const signed = await storage.createSignedUploadUrl({ objectPath, contentType, maxBytes });

      const asset = await db.create({
        ownerId,
        kind,
        bucket: config.storage.bucket,
        objectPath,
        contentType,
        sizeBytes,
      });

      return {
        mediaId: asset.id,
        uploadUrl: signed.uploadUrl,
        method: signed.method,
        // The client must send these verbatim. They are part of the signature, so an
        // upload with different headers is rejected by Google, not by us.
        headers: signed.headers,
        expiresAt: signed.expiresAt,
      };
    },

    async commitUpload({ ownerId, mediaId, width, height, durationMs }) {
      const asset = await db.byId(mediaId);
      if (!asset) throw new NotFoundError('Upload');
      if (asset.owner_id !== ownerId) throw new ForbiddenError('That upload belongs to someone else.');
      if (asset.status === 'committed') return serialiseMedia(asset);

      const object = await storage.statObject(asset.object_path);
      if (!object) {
        throw new BadRequestError('The file did not arrive. Upload it and try again.', 'UPLOAD_NOT_FOUND');
      }

      // The signed URL constrains the length range at Google's edge, but the declared
      // content type is worth re-checking: it is what every client will trust later.
      if (object.contentType && object.contentType !== asset.content_type) {
        await storage.deleteObject(asset.object_path);
        await db.markDeleted(asset.id);
        throw new BadRequestError('The uploaded file is not the type you asked to upload.', 'UPLOAD_TYPE_MISMATCH');
      }

      const maxBytes = VIDEO_TYPES.includes(asset.content_type)
        ? config.storage.maxVideoBytes
        : config.storage.maxImageBytes;

      if (object.sizeBytes > maxBytes) {
        await storage.deleteObject(asset.object_path);
        await db.markDeleted(asset.id);
        throw new BadRequestError('That file is larger than the limit.', 'UPLOAD_TOO_LARGE');
      }

      const committed = await db.commit({
        id: asset.id,
        actualBytes: object.sizeBytes,
        checksum: object.checksum,
        width,
        height,
        durationMs,
      });

      return serialiseMedia(committed ?? (await db.byId(asset.id)));
    },

    async get({ mediaId, viewerId }) {
      const asset = await db.byId(mediaId);
      if (!asset) throw new NotFoundError('Media');
      // Committed media is public once it is attached to public content; a pending
      // upload is only visible to the person who started it.
      if (asset.status !== 'committed' && asset.owner_id !== viewerId) throw new NotFoundError('Media');
      return serialiseMedia(asset);
    },

    async remove({ ownerId, mediaId }) {
      const asset = await db.byId(mediaId);
      if (!asset) throw new NotFoundError('Media');
      if (asset.owner_id !== ownerId) throw new ForbiddenError('That upload belongs to someone else.');

      await db.markDeleted(asset.id);
      await storage.deleteObject(asset.object_path);
    },

    /**
     * Called by posts, print requests and messages when they are created.
     *
     * Returns the assets in the order the caller asked for them, and throws if any id is
     * missing — a post that silently drops two of its five photos is worse than a
     * rejected post, because the person does not find out until later.
     */
    async attachToEntity({ ids, ownerId, entityType, entityId }) {
      if (!ids?.length) return [];

      const unique = [...new Set(ids)];
      const attached = await db.attach({ ids: unique, ownerId, entityType, entityId });

      if (attached.length !== unique.length) {
        const found = new Set(attached.map((a) => a.id));
        const missing = unique.filter((id) => !found.has(id));
        throw new BadRequestError(
          'Some attachments are not ready, not yours, or already used elsewhere.',
          'MEDIA_NOT_ATTACHABLE',
          { mediaIds: missing },
        );
      }

      const byId = new Map(attached.map((a) => [a.id, a]));
      return unique.map((id) => serialiseMedia(byId.get(id)));
    },

    async forEntity(entityType, entityId) {
      const rows = await db.forEntity(entityType, entityId);
      return rows.map(serialiseMedia);
    },

    /** Called when the thing the media belonged to is deleted. */
    async removeForEntity(entityType, entityId) {
      const rows = await db.markDeletedForEntity(entityType, entityId);
      for (const row of rows) {
        await storage.deleteObject(row.object_path).catch(() => {});
      }
      return rows.length;
    },

    /**
     * The sweeper. Run it on a schedule.
     *
     * Database first, bucket second: a row marked deleted whose object survives is a
     * small bill, while an object deleted out from under a live row is a broken image in
     * someone's post.
     */
    async sweepAbandoned({ olderThanHours = 24, limit = 500 } = {}) {
      const rows = await db.findSweepable({ olderThanHours, limit });
      let removed = 0;

      for (const row of rows) {
        await db.markDeleted(row.id);
        const ok = await storage.deleteObject(row.object_path).catch(() => false);
        if (ok) removed += 1;
      }

      if (rows.length) log.info({ candidates: rows.length, removed }, 'swept abandoned uploads');
      return { candidates: rows.length, removed };
    },
  };
}

export const mediaService = makeMediaService();
