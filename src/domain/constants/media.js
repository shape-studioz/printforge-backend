/**
 * Media kinds and lifecycle.
 *
 * `kind` decides the size limit and whether a video is allowed at all — an avatar never
 * is. `status` is the lifecycle: a row exists before the bytes do, so an object always
 * has an owner and a limit before anyone can write to it.
 */

export const MediaKind = Object.freeze({
  POST: 'post',
  AVATAR: 'avatar',
  REQUEST: 'request',
  MESSAGE: 'message',
  COMMUNITY: 'community',
});

export const MediaStatus = Object.freeze({
  PENDING: 'pending',
  COMMITTED: 'committed',
  DELETED: 'deleted',
});

export const MEDIA_KINDS = Object.values(MediaKind);
export const MEDIA_STATUSES = Object.values(MediaStatus);

export const IMAGE_TYPES = Object.freeze([
  'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
]);

export const VIDEO_TYPES = Object.freeze(['video/mp4', 'video/quicktime']);

/** Only these kinds may carry a video. A profile photo is not a film. */
export const VIDEO_ALLOWED_KINDS = Object.freeze([MediaKind.POST, MediaKind.MESSAGE, MediaKind.REQUEST]);

export function isVideoType(contentType) {
  return VIDEO_TYPES.includes(contentType);
}

export function isImageType(contentType) {
  return IMAGE_TYPES.includes(contentType);
}
