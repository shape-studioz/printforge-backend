/**
 * Request shapes for `/v1/media`.
 *
 * The content-type check is deliberately in **two** places: here, so a bad request gets
 * an immediate 422 naming the field, and in `domain/entities/media-asset.entity.js`, so
 * no caller can reach the bucket without it. The allow-list is an allow-list, not a
 * block-list: anything not named is refused, because a bucket that will accept
 * `text/html` from a signed URL is a stored-XSS host with a CDN in front of it.
 */
import { z } from 'zod';
import { MEDIA_KINDS, IMAGE_TYPES, VIDEO_TYPES, VIDEO_ALLOWED_KINDS } from '../../../../domain/constants/media.js';
import config from '../../../../infrastructure/config/index.js';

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

    if (isVideo && !VIDEO_ALLOWED_KINDS.includes(body.kind)) {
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
