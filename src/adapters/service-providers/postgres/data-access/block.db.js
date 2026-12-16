/** Blocks, as SQL. */
import { queryOne, queryMany } from '../pool.js';

export function makeBlockDb({ one = queryOne, many = queryMany } = {}) {
  return {
    async block({ blockerId, blockedId, reason = null }) {
      return one(
        `INSERT INTO public.user_blocks (blocker_id, blocked_id, reason)
         VALUES ($1, $2, $3)
         ON CONFLICT (blocker_id, blocked_id) DO UPDATE SET reason = EXCLUDED.reason
         RETURNING blocker_id, blocked_id, created_at`,
        [blockerId, blockedId, reason],
      );
    },

    async unblock({ blockerId, blockedId }) {
      return one(
        `DELETE FROM public.user_blocks
          WHERE blocker_id = $1 AND blocked_id = $2
          RETURNING blocker_id`,
        [blockerId, blockedId],
      );
    },

    /** Either direction counts: a block hides content both ways, so one query answers both. */
    async isBlockedEitherWay({ userId, otherId }) {
      const row = await one(
        `SELECT 1 AS yes FROM public.user_blocks
          WHERE (blocker_id = $1 AND blocked_id = $2)
             OR (blocker_id = $2 AND blocked_id = $1)
          LIMIT 1`,
        [userId, otherId],
      );
      return Boolean(row);
    },

    async listBlocked({ blockerId, limit, cursor = null }) {
      const values = [blockerId];
      const where = ['b.blocker_id = $1'];

      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        where.push(`(b.created_at, b.blocked_id) < ($${values.length - 1}::TIMESTAMPTZ, $${values.length}::UUID)`);
      }

      values.push(limit + 1);
      return many(
        `SELECT b.blocked_id, b.reason, b.created_at,
                u.display_name, u.username, u.photo_url
           FROM public.user_blocks b
           JOIN public.users u ON u.id = b.blocked_id
          WHERE ${where.join(' AND ')}
          ORDER BY b.created_at DESC, b.blocked_id DESC
          LIMIT $${values.length}`,
        values,
      );
    },
  };
}

export const blockDb = makeBlockDb();
