/**
 * Object storage, as a use case sees it.
 *
 * Nothing here says "Google". The media use cases ask for a signed upload, a stat and a
 * delete; whether that is GCS, S3 or a folder on disk is the adapter's problem.
 */
import { definePort } from '../repositories/define-port.js';

export const StorageServicePort = definePort('StorageService', [
  'isConfigured',
  'createSignedUploadUrl',
  'createSignedReadUrl',
  'statObject',
  'deleteObject',
  'publicUrl',
]);
