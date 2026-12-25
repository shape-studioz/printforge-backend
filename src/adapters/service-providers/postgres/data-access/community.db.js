/** Communities, as SQL. */
import { query, queryOne, queryMany } from '../pool.js';
import { ONLINE_WINDOW_SECONDS } from '../../../../domain/constants/user.js';

const COMMUNITY_SELECT = `
  c.id, c.slug, c.name, c.description, c.visibility, c.join_policy, c.tech, c.printer_id,
  c.tags, c.rules, c.avatar_url, c.banner_url, c.created_by, c.member_count, c.post_count,
  c.created_at, c.updated_at, c.deleted_at,
  (SELECT COUNT(*)::INTEGER
     FROM public.community_members om
     JOIN public.users ou ON ou.id = om.user_id
    WHERE om.community_id = c.id AND om.status = 'active' AND ou.status = 'active'
      AND ou.last_seen_at > now() - make_interval(secs => ${ONLINE_WINDOW_SECONDS})) AS online_count,
  pm.brand AS printer_brand, pm.model AS printer_model
`;

const COMMUNITY_JOINS = `
  FROM public.communities c
  LEFT JOIN public.printer_models pm ON pm.id = c.printer_id
`;

/**
 * The viewer's own standing, joined onto every read.
 *
 * Without it the header cannot decide between "Join", "Requested" and "Leave", and the
 * client would need a second call to render its first screen.
 */
function viewerJoin(viewerId, values) {
  values.push(viewerId);
  const n = values.length;
  return {
    join: `LEFT JOIN public.community_members vm ON vm.community_id = c.id AND vm.user_id = $${n}::UUID`,
    select: 'vm.role AS viewer_role, vm.status AS viewer_status',
  };
}

export function makeCommunityDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    async create(community) {
      return one(
        `INSERT INTO public.communities
           (slug, name, description, visibility, join_policy, tech, printer_id, tags, rules,
            avatar_url, banner_url, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::TEXT[], $9::TEXT[], $10, $11, $12)
         RETURNING id, slug`,
        [
          community.slug,
          community.name,
          community.description,
          community.visibility,
          community.joinPolicy,
          community.tech,
          community.printerId,
          community.tags,
          community.rules,
          community.avatarUrl,
          community.bannerUrl,
          community.createdBy,
        ],
      );
    },

    async findById(id, viewerId = null) {
      const values = [id];
      const viewer = viewerJoin(viewerId, values);
      return one(
        `SELECT ${COMMUNITY_SELECT}, ${viewer.select}
         ${COMMUNITY_JOINS}
         ${viewer.join}
          WHERE c.id = $1 AND c.deleted_at IS NULL`,
        values,
      );
    },

    async findBySlug(slug, viewerId = null) {
      const values = [slug];
      const viewer = viewerJoin(viewerId, values);
      return one(
        `SELECT ${COMMUNITY_SELECT}, ${viewer.select}
         ${COMMUNITY_JOINS}
         ${viewer.join}
          WHERE c.slug = $1 AND c.deleted_at IS NULL`,
        values,
      );
    },

    async isSlugTaken(slug) {
      const row = await one('SELECT 1 AS yes FROM public.communities WHERE slug = $1', [slug]);
      return Boolean(row);
    },

    async update(id, fields) {
      const columns = {
        name: 'name',
        description: 'description',
        visibility: 'visibility',
        joinPolicy: 'join_policy',
        tech: 'tech',
        printerId: 'printer_id',
        tags: 'tags',
        rules: 'rules',
        avatarUrl: 'avatar_url',
        bannerUrl: 'banner_url',
      };

      const values = [id];
      const sets = [];
      for (const [key, column] of Object.entries(columns)) {
        if (!(key in fields)) continue;
        values.push(fields[key]);
        const cast = key === 'tags' || key === 'rules' ? '::TEXT[]' : '';
        sets.push(`${column} = $${values.length}${cast}`);
      }
      if (!sets.length) return null;
      sets.push('updated_at = now()');

      return one(
        `UPDATE public.communities SET ${sets.join(', ')}
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id`,
        values,
      );
    },

    async softDelete(id) {
      return one(
        `UPDATE public.communities SET deleted_at = now(), updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id`,
        [id],
      );
    },

    /**
     * The directory.
     *
     * Private rooms are listed — only their posts are hidden — so someone can find one
     * and ask to join. Hiding them entirely would make a private community impossible
     * to grow.
     */
    async list({ q = null, tech = null, printerId = null, sort = 'popular', viewerId = null, limit = 21, cursor = null }) {
      const values = [];
      const viewer = viewerJoin(viewerId, values);
      const where = ['c.deleted_at IS NULL'];

      if (q) {
        values.push(q);
        where.push(`c.search_tsv @@ websearch_to_tsquery('english', $${values.length})`);
      }
      if (tech) {
        values.push(tech);
        where.push(`c.tech = $${values.length}`);
      }
      if (printerId) {
        values.push(printerId);
        where.push(`c.printer_id = $${values.length}`);
      }

      const recent = sort === 'recent';
      if (cursor) {
        if (recent) {
          values.push(cursor.createdAt, cursor.id);
          const n = values.length;
          where.push(`(c.created_at, c.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
        } else {
          values.push(cursor.memberCount, cursor.id);
          const n = values.length;
          where.push(`(c.member_count, c.id) < ($${n - 1}::INTEGER, $${n}::UUID)`);
        }
      }
      values.push(limit);

      const order = recent
        ? 'c.created_at DESC, c.id DESC'
        : 'c.member_count DESC, c.id DESC';

      return many(
        `SELECT ${COMMUNITY_SELECT}, ${viewer.select}
         ${COMMUNITY_JOINS}
         ${viewer.join}
          WHERE ${where.join(' AND ')}
          ORDER BY ${order}
          LIMIT $${values.length}`,
        values,
      );
    },

    /** "My communities" — joined, newest membership first. */
    async listForUser({ userId, viewerId = null, limit = 21, cursor = null }) {
      const values = [userId];
      const viewer = viewerJoin(viewerId, values);
      const where = ['c.deleted_at IS NULL', 'm.user_id = $1', "m.status = 'active'"];

      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(m.created_at, c.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${COMMUNITY_SELECT}, ${viewer.select}, m.created_at AS joined_at, m.role AS my_role
         ${COMMUNITY_JOINS}
         JOIN public.community_members m ON m.community_id = c.id
         ${viewer.join}
          WHERE ${where.join(' AND ')}
          ORDER BY m.created_at DESC, c.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async getMembership({ communityId, userId }) {
      if (!userId) return null;
      return one(
        `SELECT community_id, user_id, role, status, created_at, updated_at
           FROM public.community_members
          WHERE community_id = $1 AND user_id = $2`,
        [communityId, userId],
      );
    },

    /**
     * Join, or re-join.
     *
     * `ON CONFLICT DO NOTHING` rather than an upsert: a banned row must not be
     * overwritten by the banned person tapping Join again, which is the one thing a ban
     * is for. The caller reads back the row to find out where it stands.
     */
    async addMember({ communityId, userId, role = 'member', status = 'active' }) {
      const result = await run(
        `INSERT INTO public.community_members (community_id, user_id, role, status)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (community_id, user_id) DO NOTHING`,
        [communityId, userId, role, status],
      );
      return result.rowCount > 0;
    },

    /** Promote, demote, approve or ban. Returns the row as it now stands. */
    async setMembership({ communityId, userId, role = null, status = null }) {
      const values = [communityId, userId];
      const sets = [];
      if (role) {
        values.push(role);
        sets.push(`role = $${values.length}`);
      }
      if (status) {
        values.push(status);
        sets.push(`status = $${values.length}`);
      }
      if (!sets.length) return null;
      sets.push('updated_at = now()');

      return one(
        `UPDATE public.community_members SET ${sets.join(', ')}
          WHERE community_id = $1 AND user_id = $2
          RETURNING community_id, user_id, role, status`,
        values,
      );
    },

    async removeMember({ communityId, userId }) {
      const result = await run(
        'DELETE FROM public.community_members WHERE community_id = $1 AND user_id = $2',
        [communityId, userId],
      );
      return result.rowCount > 0;
    },

    async listMembers({ communityId, status = 'active', viewerId = null, limit = 21, cursor = null }) {
      const values = [communityId, status, viewerId];
      const where = ['m.community_id = $1', 'm.status = $2', "u.status = 'active'"];

      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(m.created_at, u.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT u.id, u.display_name, u.username, u.photo_url, u.bio, u.user_type, u.experience_level, u.is_private,
                COALESCE(s.followers, 0) AS stat_followers,
                (COALESCE(s.questions, 0) + COALESCE(s.showcases, 0)) AS stat_posts,
                m.role, m.status, m.created_at,
                (vf.follower_id IS NOT NULL) AS viewer_following,
                (vr.requester_id IS NOT NULL) AS viewer_requested
           FROM public.community_members m
           JOIN public.users u ON u.id = m.user_id
           LEFT JOIN public.user_stats s ON s.user_id = u.id
           LEFT JOIN public.follows vf ON vf.follower_id = $3::UUID AND vf.followee_id = u.id
           LEFT JOIN public.follow_requests vr ON vr.requester_id = $3::UUID AND vr.target_id = u.id
          WHERE ${where.join(' AND ')}
          ORDER BY
            CASE m.role WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END,
            m.created_at DESC, u.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    /** Used to refuse the last owner's exit. */
    async countOwners(communityId) {
      const row = await one(
        `SELECT COUNT(*)::INTEGER AS owners
           FROM public.community_members
          WHERE community_id = $1 AND role = 'owner' AND status = 'active'`,
        [communityId],
      );
      return row?.owners ?? 0;
    },

    /** Same shape as the post counters: clamped, and moved by the caller's transaction. */
    async adjustCounters(communityId, { members = 0, posts = 0 }) {
      if (!members && !posts) return null;
      return one(
        `UPDATE public.communities
            SET member_count = GREATEST(0, member_count + $2),
                post_count   = GREATEST(0, post_count + $3),
                updated_at   = now()
          WHERE id = $1
          RETURNING member_count, post_count`,
        [communityId, members, posts],
      );
    },
  };
}

export const communityDb = makeCommunityDb();
