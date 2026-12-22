/**
 * `StorageServicePort`, backed by Cloudflare R2.
 *
 * R2 speaks S3, so this is the AWS SDK pointed at the account's R2 endpoint,
 * `https://<account id>.r2.cloudflarestorage.com`, with region `auto` — R2 has no regions
 * in the AWS sense, and the SDK refuses to sign without one.
 *
 * The reason to prefer it for media: R2 charges nothing for egress. Every image a feed
 * shows is a read, and on R2 reads served through the bucket's public domain cost
 * nothing per byte, where Neon's allowance is shared with the database.
 *
 * Reads go through the bucket's public URL (`R2_PUBLIC_BASE_URL`: the r2.dev subdomain or
 * a custom domain attached in the dashboard). The S3 endpoint itself does not serve
 * anonymous reads, so without a public base the API can still sign uploads but the
 * URLs it hands out would not load; config refuses to call that "configured".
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

const log = createLogger('r2-storage');

export function makeR2StorageService({ storageConfig = config.storage } = {}) {
  const settings = storageConfig.r2;
  let s3 = null;

  function client() {
    if (!storageConfig.enabled) {
      throw new ServiceUnavailableError('File uploads are not configured on this server.', 'STORAGE_NOT_CONFIGURED');
    }
    if (!s3) {
      s3 = new S3Client({
        region: 'auto',
        endpoint: settings.endpoint,
        // R2 accepts both styles; path style keeps the bucket out of the hostname, so a
        // bucket name with dots never breaks TLS on the account endpoint.
        forcePathStyle: true,
        // Newer SDKs stamp a CRC32 of the (empty, at signing time) body into presigned
        // URLs. R2 validates checksums it is sent, so a URL carrying one would reject
        // the real bytes. Only add checksums where an operation requires them.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
        credentials: {
          accessKeyId: settings.accessKeyId,
          secretAccessKey: settings.secretAccessKey,
        },
      });
      log.info({ bucket: settings.bucket, endpoint: settings.endpoint }, 'cloudflare r2 client ready');
    }
    return s3;
  }

  const service = {
    isConfigured: () => storageConfig.enabled,

    /**
     * A presigned PUT the client sends the bytes to.
     *
     * `ContentType` is part of the signature, so the upload cannot be stored as a
     * different type than the one that was approved. As with any S3 presigned PUT the
     * size cannot be pinned at the edge; commit re-reads the real size from the bucket
     * and refuses a mismatch, and the sweeper removes anything never committed.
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
          maxBytes,
          expiresAt,
        };
      } catch (err) {
        if (err instanceof ServiceUnavailableError) throw err;
        log.error({ err, objectPath }, 'could not sign an upload url');
        throw new ApplicationError('Could not start the upload. Try again.', {
          httpStatusCode: 502,
          code: 'STORAGE_SIGN_FAILED',
          cause: err,
        });
      }
    },

    /** A presigned GET, for objects that should not be read through the public domain. */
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

    /** Idempotent: R2 answers 204 for a key that was never there. */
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
      return `${storageConfig.publicBaseUrl.replace(/\/+$/, '')}/${objectPath}`;
    },
  };

  return StorageServicePort.assertImplements(service);
}
