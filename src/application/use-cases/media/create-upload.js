/**
 * Step 1 of the three-step upload: a `pending` row and a signed PUT URL.
 *
 *   1. POST /media/uploads           → this
 *   2. the client PUTs the bytes straight to the bucket — they never touch this process
 *   3. POST /media/uploads/:id/commit → the server checks the object really landed
 *
 * **Sign first, insert second.** If signing fails there is no orphan `pending` row for
 * the sweeper to collect later; if the insert fails, the URL is never returned, so
 * nobody can write to the object it would have authorised.
 */
import { ConflictError, ServiceUnavailableError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertUploadAllowed } from '../../../domain/entities/media-asset.entity.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { buildObjectPath } from './object-path.js';

/** A busy person posting photos, not a script filling a bucket. */
const MAX_UPLOADS_PER_HOUR = 120;

export function makeCreateUpload({ mediaRepository, auditRepository, storage, clock, limits, bucketName }) {
  return withDomainErrors(async function createUpload({ ownerId, kind, contentType, sizeBytes }, context = {}) {
    if (!storage.isConfigured()) {
      throw new ServiceUnavailableError('File uploads are not configured on this server.', 'STORAGE_NOT_CONFIGURED');
    }

    // The domain owns "may this kind carry this type, at this size" — so a cron job or
    // an admin importer cannot upload a 300 MB `text/html` avatar by skipping the HTTP
    // validator.
    const { maxBytes } = assertUploadAllowed({ kind, contentType, sizeBytes }, limits);

    const recent = await mediaRepository.countRecentUploads(ownerId, 60);
    if (recent >= MAX_UPLOADS_PER_HOUR) {
      throw new ConflictError('You have started a lot of uploads recently. Try again later.', 'UPLOAD_QUOTA_REACHED');
    }

    const objectPath = buildObjectPath({ kind, ownerId, contentType, now: clock.now() });
    const signed = await storage.createSignedUploadUrl({ objectPath, contentType, maxBytes });

    const asset = await mediaRepository.create({
      ownerId,
      kind,
      bucket: bucketName,
      objectPath,
      contentType,
      sizeBytes,
    });

    await auditRepository.record({
      action: AuditAction.MEDIA_UPLOAD_STARTED,
      actorId: ownerId,
      entityType: 'media',
      entityId: asset.id,
      data: { kind, contentType, sizeBytes },
      context,
    });

    return {
      mediaId: asset.id,
      uploadUrl: signed.uploadUrl,
      method: signed.method,
      // The client must send these verbatim. They are part of the signature, so an
      // upload with different headers is rejected by the bucket, not by us.
      headers: signed.headers,
      expiresAt: signed.expiresAt,
    };
  });
}

export { MAX_UPLOADS_PER_HOUR };
