/**
 * `StorageServicePort`, backed by Neon Object Storage.
 *
 * Neon speaks S3, so this is the AWS SDK with two settings that are not optional:
 * `forcePathStyle`, because Neon addresses buckets by path and not by subdomain, and an
 * explicit endpoint, because the bucket lives on a branch rather than in an AWS region.
 * Both come from the `AWS_*` variables `neon deploy` writes.
 *
 * Storage is branch-scoped, which is the reason to prefer it here: a development branch
 * gets its own copy of the objects *and* of the rows that point at them, so a test that
 * deletes an image cannot reach into production.
 *
 * Unconfigured it reports itself so rather than throwing at import, so the API still
 * boots for every endpoint that does not touch media.
 */
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { StorageServicePort } from '../../../application/services/storage.service.js';
import { ApplicationError, ServiceUnavailableError } from '../../../application/errors/index.js';
import { createLogger } from '../../../infrastructure/logger/index.js';
import config from '../../../infrastructure/config/index.js';

const log = createLogger('neon-storage');

export function makeNeonStorageService({ storageConfig = config.storage } = {}) {
  const settings = storageConfig.neon;
  let s3 = null;

  function client() {
    if (!storageConfig.enabled) {
      throw new ServiceUnavailableError('File uploads are not configured on this server.', 'STORAGE_NOT_CONFIGURED');
    }
    if (!s3) {
      s3 = new S3Client({
        region: settings.region,
        endpoint: settings.endpoint,
        // Neon requires path-style addressing; the SDK defaults to virtual-hosted style
        // and would resolve a hostname that does not exist.
        forcePathStyle: true,
        // Without this the SDK stamps a CRC32 of an *empty* body into the presigned
        // URL, because at signing time there is no body to hash. Neon currently lets it
        // pass, but the client is uploading bytes that do not match the checksum in its
        // own URL, and anything that starts enforcing it would break every upload.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        credentials: {
          accessKeyId: settings.accessKeyId,
          secretAccessKey: settings.secretAccessKey,
        },
      });
      log.info({ bucket: settings.bucket, endpoint: settings.endpoint }, 'neon object storage client ready');
    }
    return s3;
  }

  const service = {
    isConfigured: () => storageConfig.enabled,

    /**
     * A presigned PUT the client sends the bytes to.
     *
     * `ContentType` is part of the signature, so the upload cannot be stored as a
     * different type than the one that was approved.
     *
     * What this cannot do, and GCS can, is pin the size at the edge: S3 has no
     * equivalent of `x-goog-content-length-range` on a presigned PUT. The guarantee is
     * not lost, it moves — the commit step re-reads the object's real size and content
     * type from the bucket and refuses anything that does not match what was signed for,
     * and the sweeper deletes whatever was never committed. An oversized upload
     * therefore costs one object's worth of storage for at most a day, instead of being
     * refused mid-flight.
     */
    async createSignedUploadUrl({ objectPath, contentType, maxBytes }) {
      const expiresAt = new Date(Date.now() + storageConfig.signedUrlTtlSeconds * 1000);

      try {
        const uploadUrl = await getSignedUrl(
          client(),
          new PutObjectCommand({
            Bucket: settings.bucket,
            Key: objectPath,
            ContentType: contentType,
          }),
          { expiresIn: storageConfig.signedUrlTtlSeconds },
        );

        return {
          uploadUrl,
          method: 'PUT',
          headers: { 'Content-Type': contentType },
          // Advisory, not enforced by the signature: the client should refuse to send
          // more than this, and the commit will refuse it if the client does not.
          maxBytes,
          expiresAt,
        };
      } catch (err) {
        log.error({ err, objectPath }, 'could not sign an upload url');
        throw new ApplicationError('Could not start the upload. Try again.', {
          httpStatusCode: 502,
          code: 'STORAGE_SIGN_FAILED',
          cause: err,
        });
      }
    },

    /** A presigned GET, for a private bucket. A public_read bucket uses `publicUrl`. */
    async createSignedReadUrl({ objectPath, ttlSeconds = 3600 }) {
      return getSignedUrl(
        client(),
        new GetObjectCommand({ Bucket: settings.bucket, Key: objectPath }),
        { expiresIn: ttlSeconds },
      );
    },

    /** What actually landed. Null when the object is not there. */
    async statObject(objectPath) {
      try {
        const head = await client().send(
          new HeadObjectCommand({ Bucket: settings.bucket, Key: objectPath }),
        );
        return {
          sizeBytes: Number(head.ContentLength),
          contentType: head.ContentType,
          // S3 quotes its ETags; an MD5 with quotes round it compares unequal to itself.
          checksum: head.ETag ? head.ETag.replaceAll('"', '') : null,
          updatedAt: head.LastModified,
        };
      } catch (err) {
        const status = err?.$metadata?.httpStatusCode;
        if (status === 404 || err?.name === 'NotFound' || err?.name === 'NoSuchKey') return null;
        log.error({ err, objectPath }, 'could not stat an object');
        throw new ApplicationError('Could not verify the upload.', {
          httpStatusCode: 502,
          code: 'STORAGE_STAT_FAILED',
          cause: err,
        });
      }
    },

    /** Idempotent: S3 answers 204 for a key that was never there, which is the right answer. */
    async deleteObject(objectPath) {
      try {
        await client().send(new DeleteObjectCommand({ Bucket: settings.bucket, Key: objectPath }));
        return true;
      } catch (err) {
        log.error({ err, objectPath }, 'could not delete an object');
        return false;
      }
    },

    publicUrl(objectPath) {
      const base = storageConfig.publicBaseUrl || `${settings.endpoint}/${settings.bucket}`;
      return `${base.replace(/\/+$/, '')}/${objectPath}`;
    },
  };

  return StorageServicePort.assertImplements(service);
}
