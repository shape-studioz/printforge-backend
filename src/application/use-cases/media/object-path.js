/**
 * Where an uploaded file lands in the bucket.
 *
 * Object paths are **generated, never taken from the client**. A client-supplied name is
 * a path-traversal and an overwrite primitive at once, and the original file name is not
 * worth either. The date prefix keeps the bucket browsable and makes a lifecycle rule by
 * age trivial to write.
 */
import { randomUUID } from 'node:crypto';

const EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
};

export function buildObjectPath({ kind, ownerId, contentType, now = new Date(), uuid = randomUUID }) {
  const pad = (n) => String(n).padStart(2, '0');
  const datePart = `${now.getUTCFullYear()}/${pad(now.getUTCMonth() + 1)}/${pad(now.getUTCDate())}`;
  const extension = EXTENSIONS[contentType] ?? 'bin';
  return `${kind}/${datePart}/${ownerId}/${uuid()}.${extension}`;
}

export { EXTENSIONS };
