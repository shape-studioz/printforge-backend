/**
 * Upload request shapes, and the content-type allow-list.
 *
 * The allow-list is an allow-list, not a block-list: anything not named here is refused.
 * A bucket that will accept `text/html` from a signed URL is a stored-XSS host with a
 * CDN in front of it.
 */
import { z } from 'zod';
import config from '../../config/index.js';
import { publicUrl } from '../../shared/storage/gcs.js';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime'];

export const MEDIA_KINDS = ['post', 'avatar', 'request', 'message', 'community'];

/** Which kinds may carry a video at all. An avatar is never a video. */
const VIDEO_ALLOWED_KINDS = new Set(['post', 'message', 'request']);

export const createUploadBody = z
  .object({
    kind: z.enum(MEDIA_KINDS),
    contentType: z.string().trim().toLowerCase(),
    sizeBytes: z.coerce.number().int().positive(),
    fileName: z.string().trim().max(200).optional(),
  })
  .superRefine((body, ctx) => {
    const isImage = IMAGE_TYPES.includes(body.contentType);
    const isVideo = VIDEO_TYPES.includes(body.contentType);

    if (!isImage && !isVideo) {
      ctx.addIssue({
        code: 'custom',
        path: ['contentType'],
        message: `Unsupported file type. Allowed: ${[...IMAGE_TYPES, ...VIDEO_TYPES].join(', ')}.`,
      });
      return;
    }

    if (isVideo && !VIDEO_ALLOWED_KINDS.has(body.kind)) {
      ctx.addIssue({ code: 'custom', path: ['contentType'], message: `A ${body.kind} cannot be a video.` });
      return;
    }

    const max = isVideo ? config.storage.maxVideoBytes : config.storage.maxImageBytes;
    if (body.sizeBytes > max) {
      ctx.addIssue({
        code: 'custom',
        path: ['sizeBytes'],
        message: `That file is too large. The limit is ${Math.floor(max / 1024 / 1024)} MB.`,
      });
    }
  });

export const commitUploadBody = z.object({
  width: z.coerce.number().int().positive().max(20000).optional(),
  height: z.coerce.number().int().positive().max(20000).optional(),
  durationMs: z.coerce.number().int().positive().max(3 * 60 * 60 * 1000).optional(),
});

export const mediaIdParam = z.object({ mediaId: z.uuid() });

export function serialiseMedia(row) {
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    url: row.status === 'committed' ? publicUrl(row.object_path) : null,
    contentType: row.content_type,
    isVideo: VIDEO_TYPES.includes(row.content_type),
    sizeBytes: row.actual_bytes ?? row.size_bytes,
    width: row.width,
    height: row.height,
    durationMs: row.duration_ms,
    status: row.status,
    createdAt: row.created_at,
  };
}
