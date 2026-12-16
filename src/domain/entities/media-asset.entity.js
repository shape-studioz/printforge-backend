/**
 * An uploaded file, tracked from before it exists.
 *
 * The size and type rules live here because they are the same rules whether a file
 * arrives from the app, an admin tool or a migration script. The limits themselves are
 * injected: they are configuration, and the domain does not read configuration.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import {
  MediaKind,
  MediaStatus,
  MEDIA_KINDS,
  MEDIA_STATUSES,
  IMAGE_TYPES,
  VIDEO_TYPES,
  VIDEO_ALLOWED_KINDS,
  isVideoType,
} from '../constants/media.js';

export function makeMediaAsset({
  id = null,
  ownerId,
  kind,
  bucket = null,
  objectPath = null,
  contentType,
  sizeBytes,
  actualBytes = null,
  width = null,
  height = null,
  durationMs = null,
  status = MediaStatus.PENDING,
  entityType = null,
  entityId = null,
  createdAt = null,
  committedAt = null,
} = {}) {
  const issues = [];

  if (!ownerId) issues.push({ field: 'ownerId', message: 'An upload needs an owner.' });
  if (!MEDIA_KINDS.includes(kind)) issues.push({ field: 'kind', message: `Unknown media kind "${kind}".` });
  if (!MEDIA_STATUSES.includes(status)) issues.push({ field: 'status', message: `Unknown status "${status}".` });

  const size = Number(sizeBytes);
  if (!Number.isFinite(size) || size <= 0) issues.push({ field: 'sizeBytes', message: 'A file has a size.' });

  if (issues.length) throw new DomainValidationError(issues);

  const video = isVideoType(contentType);

  return Object.freeze({
    id,
    ownerId,
    kind,
    bucket,
    objectPath,
    contentType,
    sizeBytes: size,
    actualBytes,
    width,
    height,
    durationMs,
    status,
    entityType,
    entityId,
    createdAt,
    committedAt,

    isVideo: () => video,
    isPending: () => status === MediaStatus.PENDING,
    isCommitted: () => status === MediaStatus.COMMITTED,
    isDeleted: () => status === MediaStatus.DELETED,
    isAttached: () => Boolean(entityId),
    isOwnedBy: (userId) => ownerId === userId,

    /** The size the client should be billed against: what actually landed, if known. */
    effectiveSize: () => actualBytes ?? size,
  });
}

/**
 * Is this file allowed at all, and is it within the limit for its kind?
 *
 * The allow-list is an allow-list: anything not named is refused. A bucket that accepts
 * `text/html` behind a CDN is a stored-XSS host.
 *
 * @param {{maxImageBytes:number, maxVideoBytes:number}} limits — injected, not read
 */
export function assertUploadAllowed({ kind, contentType, sizeBytes }, limits) {
  const issues = [];

  const image = IMAGE_TYPES.includes(contentType);
  const video = VIDEO_TYPES.includes(contentType);

  if (!image && !video) {
    issues.push({
      field: 'contentType',
      message: `Unsupported file type. Allowed: ${[...IMAGE_TYPES, ...VIDEO_TYPES].join(', ')}.`,
    });
    throw new DomainValidationError(issues);
  }

  if (video && !VIDEO_ALLOWED_KINDS.includes(kind)) {
    issues.push({ field: 'contentType', message: `A ${kind} cannot be a video.` });
  }

  const max = video ? limits.maxVideoBytes : limits.maxImageBytes;
  if (Number(sizeBytes) > max) {
    issues.push({
      field: 'sizeBytes',
      message: `That file is too large. The limit is ${Math.floor(max / 1024 / 1024)} MB.`,
    });
  }

  if (issues.length) throw new DomainValidationError(issues);
  return { isVideo: video, maxBytes: max };
}

/** How many photos one post may carry. */
export const MAX_MEDIA_PER_POST = 6;

export function assertAttachable(asset, { ownerId, entityType, entityId }) {
  if (!asset) throw new DomainError('That attachment does not exist.', 'MEDIA_NOT_FOUND');
  if (!asset.isOwnedBy(ownerId)) throw new DomainError('That attachment belongs to someone else.', 'MEDIA_NOT_OWNED');
  if (!asset.isCommitted()) throw new DomainError('That attachment has not finished uploading.', 'MEDIA_NOT_COMMITTED');
  if (asset.isAttached() && !(asset.entityType === entityType && asset.entityId === entityId)) {
    throw new DomainError('That attachment is already used elsewhere.', 'MEDIA_ALREADY_ATTACHED');
  }
}

export { MediaKind, MediaStatus };
