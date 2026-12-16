/**
 * `StorageServicePort`, backed by Google Cloud Storage.
 *
 * Only four operations are needed: mint a V4 signed PUT, ask whether an object landed
 * and how big it is, delete one, and build a public URL. Bytes never pass through this
 * process.
 *
 * When `GCS_BUCKET` is unset the adapter reports itself unconfigured rather than
 * throwing at import time, so the API still boots for every endpoint that does not
 * touch media — which is most of local development.
 */
import { Storage } from '@google-cloud/storage';
import { StorageServicePort } from '../../../application/services/storage.service.js';
import { ApplicationError, ServiceUnavailableError } from '../../../application/errors/index.js';
import { createLogger } from '../../../infrastructure/logger/index.js';
import config from '../../../infrastructure/config/index.js';

const log = createLogger('gcs');

export function makeGcsStorageService({ storageConfig = config.storage } = {}) {
  let storage = null;
  let bucket = null;

  function client() {
    if (!storageConfig.enabled) {
      throw new ServiceUnavailableError('File uploads are not configured on this server.', 'STORAGE_NOT_CONFIGURED');
    }
    if (!storage) {
      // No explicit credentials: on GCP this picks up workload identity, and locally it
      // uses GOOGLE_APPLICATION_CREDENTIALS. Nothing secret is read by this process.
      storage = new Storage(storageConfig.projectId ? { projectId: storageConfig.projectId } : {});
      bucket = storage.bucket(storageConfig.bucket);
      log.info({ bucket: storageConfig.bucket }, 'google cloud storage client ready');
    }
    return bucket;
  }

  const service = {
    isConfigured: () => storageConfig.enabled,

    /**
     * A V4 signed URL the client PUTs the bytes to.
     *
     * `contentType` and `extensionHeaders` are part of what is signed, so the upload
     * cannot be redirected to a different type or made public by a client that edits the
     * headers. `x-goog-content-length-range` is what actually enforces the size limit at
     * Google's edge — checking the size afterwards would mean the bytes already arrived
     * and were already paid for.
     */
    async createSignedUploadUrl({ objectPath, contentType, maxBytes }) {
      const file = client().file(objectPath);
      const expiresAt = new Date(Date.now() + storageConfig.signedUrlTtlSeconds * 1000);
      const extensionHeaders = { 'x-goog-content-length-range': `1,${maxBytes}` };

      try {
        const [url] = await file.getSignedUrl({
          version: 'v4',
          action: 'write',
          expires: expiresAt,
          contentType,
          extensionHeaders,
        });

        return {
          uploadUrl: url,
          method: 'PUT',
          headers: { 'Content-Type': contentType, ...extensionHeaders },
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

    /** A signed GET, for a private bucket. A public bucket uses `publicUrl` instead. */
    async createSignedReadUrl({ objectPath, ttlSeconds = 3600 }) {
      const file = client().file(objectPath);
      const [url] = await file.getSignedUrl({
        version: 'v4',
        action: 'read',
        expires: new Date(Date.now() + ttlSeconds * 1000),
      });
      return url;
    },

    /** What actually landed. Returns null when the object is not there. */
    async statObject(objectPath) {
      try {
        const [metadata] = await client().file(objectPath).getMetadata();
        return {
          sizeBytes: Number(metadata.size),
          contentType: metadata.contentType,
          checksum: metadata.md5Hash ?? null,
          updatedAt: metadata.updated,
        };
      } catch (err) {
        if (err?.code === 404) return null;
        log.error({ err, objectPath }, 'could not stat an object');
        throw new ApplicationError('Could not verify the upload.', {
          httpStatusCode: 502,
          code: 'STORAGE_STAT_FAILED',
          cause: err,
        });
      }
    },

    /** Idempotent: deleting something that is already gone is a success. */
    async deleteObject(objectPath) {
      try {
        await client().file(objectPath).delete({ ignoreNotFound: true });
        return true;
      } catch (err) {
        log.error({ err, objectPath }, 'could not delete an object');
        return false;
      }
    },

    publicUrl(objectPath) {
      const base = storageConfig.publicBaseUrl || `https://storage.googleapis.com/${storageConfig.bucket}`;
      return `${base.replace(/\/+$/, '')}/${objectPath}`;
    },
  };

  return StorageServicePort.assertImplements(service);
}
