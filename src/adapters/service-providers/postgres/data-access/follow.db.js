/** Follows, as SQL. */
import { query, queryOne, queryMany } from '../pool.js';

const PROFILE_SELECT = `
  u.id, u.display_name, u.username, u.photo_url, u.bio, u.user_type, u.experience_level,
  COALESCE(s.followers, 0) AS stat_followers,
  (COALESCE(s.questions, 0) + COALESCE(s.showcases, 0)) AS stat_posts
`;

export function makeFollowDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    /** Idempotent, and reports whether it actually created the edge — the caller moves counters on that. */
    async follow({ followerId, followeeId }) {
      const result = await run(
        'INSERT INTO public.follows (follower_id, followee_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [followerId, followeeId],
      );
      return result.rowCount > 0;
    },

    async unfollow({ followerId, followeeId }) {
      const result = await run('DELETE FROM public.follows WHERE follower_id = $1 AND followee_id = $2', [
        followerId,
        followeeId,
      ]);
      return result.rowCount > 0;
    },

    async isFollowing({ followerId, followeeId }) {
      const row = await one('SELECT 1 AS yes FROM public.follows WHERE follower_id = $1 AND followee_id = $2', [
        followerId,
        followeeId,
      ]);
      return Boolean(row);
    },

    async listFollowers({ userId, viewerId = null, limit = 21, cursor = null }) {
      const values = [userId, viewerId];
      const where = ['f.followee_id = $1', "u.status = 'active'"];
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(f.created_at, u.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${PROFILE_SELECT}, f.created_at,
                (vf.follower_id IS NOT NULL) AS viewer_following
           FROM public.follows f
           JOIN public.users u ON u.id = f.follower_id
           LEFT JOIN public.user_stats s ON s.user_id = u.id
           LEFT JOIN public.follows vf ON vf.follower_id = $2::UUID AND vf.followee_id = u.id
          WHERE ${where.join(' AND ')}
          ORDER BY f.created_at DESC, u.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async listFollowing({ userId, viewerId = null, limit = 21, cursor = null }) {
      const values = [userId, viewerId];
      const where = ['f.follower_id = $1', "u.status = 'active'"];
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(f.created_at, u.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${PROFILE_SELECT}, f.created_at,
                (vf.follower_id IS NOT NULL) AS viewer_following
           FROM public.follows f
           JOIN public.users u ON u.id = f.followee_id
           LEFT JOIN public.user_stats s ON s.user_id = u.id
           LEFT JOIN public.follows vf ON vf.follower_id = $2::UUID AND vf.followee_id = u.id
          WHERE ${where.join(' AND ')}
          ORDER BY f.created_at DESC, u.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    /** Just the ids — what the feed and the notification fan-out need. */
    async listFollowingIds(userId) {
      const rows = await many('SELECT followee_id FROM public.follows WHERE follower_id = $1', [userId]);
      return rows.map((r) => r.followee_id);
    },

    async getViewerFollowState({ userIds, viewerId }) {
      if (!viewerId || !userIds?.length) return [];
      return many(
        'SELECT followee_id FROM public.follows WHERE follower_id = $1 AND followee_id = ANY($2::UUID[])',
        [viewerId, userIds],
      );
    },
  };
}

export const followDb = makeFollowDb();
