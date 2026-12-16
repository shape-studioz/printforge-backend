/**
 * Notification rows → the API.
 *
 * The words come back already composed, because the same sentence has to appear in the
 * push banner that arrives while the app is closed. A client that writes its own copy
 * drifts from the one Firebase delivered.
 */
import { bucketFor } from '../../domain/entities/notification.entity.js';

export function toApiNotification(row, { now = new Date() } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    entityType: row.entity_type ?? null,
    entityId: row.entity_id ?? null,
    data: row.data ?? null,
    actor: row.actor_id
      ? {
          id: row.actor_id,
          displayName: row.actor_display_name,
          username: row.actor_username,
          photoUrl: row.actor_photo_url ?? null,
        }
      : null,
    actorCount: row.actor_count ?? 1,
    read: Boolean(row.read_at),
    bucket: bucketFor(row.created_at, now),
    createdAt: row.created_at,
  };
}
