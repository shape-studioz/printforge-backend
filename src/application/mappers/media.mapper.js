/**
 * Media rows → the wire.
 *
 * `publicUrl` is passed in rather than imported. The application layer must not know
 * that the bytes live in Google Cloud Storage; the container hands the storage
 * adapter's URL builder down, and a different bucket or a different cloud changes
 * nothing here.
 */
import { isVideoType } from '../../domain/constants/media.js';
import { MediaStatus } from '../../domain/constants/media.js';
import { makeMediaAsset } from '../../domain/entities/media-asset.entity.js';

export function toDomainMediaAsset(row) {
  if (!row) return null;
  return makeMediaAsset({
    id: row.id,
    ownerId: row.owner_id,
    kind: row.kind,
    bucket: row.bucket,
    objectPath: row.object_path,
    contentType: row.content_type,
    sizeBytes: row.size_bytes,
    actualBytes: row.actual_bytes ?? null,
    width: row.width ?? null,
    height: row.height ?? null,
    durationMs: row.duration_ms ?? null,
    status: row.status,
    entityType: row.entity_type ?? null,
    entityId: row.entity_id ?? null,
    createdAt: row.created_at ?? null,
    committedAt: row.committed_at ?? null,
  });
}

export function toApiMedia(row, { publicUrl }) {
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    url: row.status === MediaStatus.COMMITTED ? publicUrl(row.object_path) : null,
    contentType: row.content_type,
    isVideo: isVideoType(row.content_type),
    sizeBytes: row.actual_bytes ?? row.size_bytes,
    width: row.width,
    height: row.height,
    durationMs: row.duration_ms,
    status: row.status,
    createdAt: row.created_at,
  };
}
