/** Follows, as SQL. */
import { query, queryOne, queryMany } from '../pool.js';
import { notBlocked } from './visibility.js';

const PROFILE_SELECT = `
  u.id, u.display_name, u.username, u.photo_url, u.bio, u.user_type, u.experience_level, u.is_private,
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
      const where = ['f.followee_id = $1', "u.status = 'active'", notBlocked('$2::UUID', 'u.id')];
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(f.created_at, u.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${PROFILE_SELECT}, f.created_at,
                (vf.follower_id IS NOT NULL) AS viewer_following,
                (vr.requester_id IS NOT NULL) AS viewer_requested
           FROM public.follows f
           JOIN public.users u ON u.id = f.follower_id
           LEFT JOIN public.user_stats s ON s.user_id = u.id
           LEFT JOIN public.follows vf ON vf.follower_id = $2::UUID AND vf.followee_id = u.id
           LEFT JOIN public.follow_requests vr ON vr.requester_id = $2::UUID AND vr.target_id = u.id
          WHERE ${where.join(' AND ')}
          ORDER BY f.created_at DESC, u.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async listFollowing({ userId, viewerId = null, limit = 21, cursor = null }) {
      const values = [userId, viewerId];
      const where = ['f.follower_id = $1', "u.status = 'active'", notBlocked('$2::UUID', 'u.id')];
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(f.created_at, u.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${PROFILE_SELECT}, f.created_at,
                (vf.follower_id IS NOT NULL) AS viewer_following,
                (vr.requester_id IS NOT NULL) AS viewer_requested
           FROM public.follows f
           JOIN public.users u ON u.id = f.followee_id
           LEFT JOIN public.user_stats s ON s.user_id = u.id
           LEFT JOIN public.follows vf ON vf.follower_id = $2::UUID AND vf.followee_id = u.id
           LEFT JOIN public.follow_requests vr ON vr.requester_id = $2::UUID AND vr.target_id = u.id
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

    // ── Requests to follow a private account ──────────────────────────────────

    /** Idempotent: asking twice is one request, and only the first is worth a notification. */
    async createRequest({ requesterId, targetId }) {
      const result = await run(
        'INSERT INTO public.follow_requests (requester_id, target_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [requesterId, targetId],
      );
      return result.rowCount > 0;
    },

    /** Reports whether there was one, so an approval cannot be replayed into a follow. */
    async deleteRequest({ requesterId, targetId }) {
      const result = await run('DELETE FROM public.follow_requests WHERE requester_id = $1 AND target_id = $2', [
        requesterId,
        targetId,
      ]);
      return result.rowCount > 0;
    },

    async listRequests({ targetId, limit = 21, cursor = null }) {
      const values = [targetId];
      const where = ['fr.target_id = $1', "u.status = 'active'"];
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(fr.created_at, u.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${PROFILE_SELECT}, fr.created_at,
                (vf.follower_id IS NOT NULL) AS viewer_following,
                (vr.requester_id IS NOT NULL) AS viewer_requested
           FROM public.follow_requests fr
           JOIN public.users u ON u.id = fr.requester_id
           LEFT JOIN public.user_stats s ON s.user_id = u.id
           LEFT JOIN public.follows vf ON vf.follower_id = $1 AND vf.followee_id = u.id
           LEFT JOIN public.follow_requests vr ON vr.requester_id = $1 AND vr.target_id = u.id
          WHERE ${where.join(' AND ')}
          ORDER BY fr.created_at DESC, u.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    /** Turns every waiting request into a follow. Returns the new followers' ids. */
    async acceptAllRequests(targetId) {
      const rows = await many(
        `WITH answered AS (
           DELETE FROM public.follow_requests WHERE target_id = $1 RETURNING requester_id
         )
         INSERT INTO public.follows (follower_id, followee_id)
         SELECT requester_id, $1 FROM answered
         ON CONFLICT DO NOTHING
         RETURNING follower_id`,
        [targetId],
      );
      return rows.map((r) => r.follower_id);
    },
  };
}

export const followDb = makeFollowDb();
