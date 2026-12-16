/** Media data access. SQL only. */
import { queryOne, queryMany } from '../pool.js';

const COLUMNS = `
  id, owner_id, kind, bucket, object_path, content_type, size_bytes, actual_bytes,
  width, height, duration_ms, status, entity_type, entity_id, created_at, committed_at
`;

export function makeMediaDb({ one = queryOne, many = queryMany } = {}) {
  return {
    async create({ ownerId, kind, bucket, objectPath, contentType, sizeBytes }) {
      return one(
        `INSERT INTO public.media_assets (owner_id, kind, bucket, object_path, content_type, size_bytes)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING ${COLUMNS}`,
        [ownerId, kind, bucket, objectPath, contentType, sizeBytes],
      );
    },

    async findById(id) {
      return one(`SELECT ${COLUMNS} FROM public.media_assets WHERE id = $1 AND status <> 'deleted'`, [id]);
    },

    async findByIds(ids) {
      if (!ids?.length) return [];
      return many(
        `SELECT ${COLUMNS} FROM public.media_assets WHERE id = ANY($1::UUID[]) AND status <> 'deleted'`,
        [ids],
      );
    },

    async markCommitted({ id, actualBytes, checksum, width, height, durationMs }) {
      return one(
        `UPDATE public.media_assets
            SET status       = 'committed',
                committed_at = now(),
                actual_bytes = $2,
                checksum     = $3,
                width        = COALESCE($4, width),
                height       = COALESCE($5, height),
                duration_ms  = COALESCE($6, duration_ms)
          WHERE id = $1 AND status = 'pending'
          RETURNING ${COLUMNS}`,
        [id, actualBytes, checksum ?? null, width ?? null, height ?? null, durationMs ?? null],
      );
    },

    /**
     * Attaches assets to the thing they belong to, and refuses to move one that is
     * already attached elsewhere. Without the `entity_id IS NULL` guard, a client could
     * send another post's media ids and re-parent someone else's photos.
     */
    async attachToEntity({ ids, ownerId, entityType, entityId }) {
      return many(
        `UPDATE public.media_assets
            SET entity_type = $3, entity_id = $4
          WHERE id = ANY($1::UUID[])
            AND owner_id = $2
            AND status = 'committed'
            AND (entity_id IS NULL OR (entity_type = $3 AND entity_id = $4))
          RETURNING ${COLUMNS}`,
        [ids, ownerId, entityType, entityId],
      );
    },

    async findForEntity(entityType, entityId) {
      return many(
        `SELECT ${COLUMNS}
           FROM public.media_assets
          WHERE entity_type = $1 AND entity_id = $2 AND status = 'committed'
          ORDER BY created_at ASC`,
        [entityType, entityId],
      );
    },

    async markDeleted(id) {
      return one(
        `UPDATE public.media_assets
            SET status = 'deleted', deleted_at = now()
          WHERE id = $1 AND status <> 'deleted'
          RETURNING id, bucket, object_path`,
        [id],
      );
    },

    async markDeletedForEntity(entityType, entityId) {
      return many(
        `UPDATE public.media_assets
            SET status = 'deleted', deleted_at = now()
          WHERE entity_type = $1 AND entity_id = $2 AND status <> 'deleted'
          RETURNING id, bucket, object_path`,
        [entityType, entityId],
      );
    },

    /**
     * What the sweeper collects: uploads that were started and abandoned, and committed
     * assets that were never attached to anything — an abandoned composer.
     */
    async findSweepable({ olderThanHours = 24, limit = 500 } = {}) {
      return many(
        `SELECT id, bucket, object_path, status
           FROM public.media_assets
          WHERE status <> 'deleted'
            AND entity_id IS NULL
            AND created_at < now() - make_interval(hours => $1)
          ORDER BY created_at ASC
          LIMIT $2`,
        [olderThanHours, limit],
      );
    },

    /** Rate-of-upload guard, cheaper than a quota table. */
    async countRecentUploads(ownerId, withinMinutes = 60) {
      const row = await one(
        `SELECT COUNT(*)::INTEGER AS count
           FROM public.media_assets
          WHERE owner_id = $1 AND created_at > now() - make_interval(mins => $2)`,
        [ownerId, withinMinutes],
      );
      return row?.count ?? 0;
    },
  };
}

export const mediaDb = makeMediaDb();
