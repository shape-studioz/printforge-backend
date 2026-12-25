/**
 * Posts, as SQL.
 *
 * The listing query is the hot path of the whole product — Home, both Explore tabs, a
 * community feed, a profile tab and search are all the same statement with different
 * predicates. It is written once, here, with:
 *
 *  - **keyset paging**, never OFFSET. Somebody posting while you scroll must not make
 *    page two repeat a row from page one.
 *  - **viewer state joined in**, not fetched per card. A twenty-card feed is one query,
 *    not forty-one.
 *  - **author and catalog labels joined in**, for the same reason: the card shows a name
 *    and a printer model, and N+1 on a feed is how a list screen takes two seconds.
 */
import { query, queryOne, queryMany } from '../pool.js';
import { postVisibleTo, notBlocked, isStaff } from './visibility.js';

/** Everything a post card or a post screen needs, including the labels it renders. */
const POST_SELECT = `
  p.id, p.author_id, p.community_id, p.type, p.title, p.body,
  p.printer_id, p.symptom_id, p.material_id, p.print_context, p.tags, p.tried,
  p.status, p.visibility, p.accepted_answer_id,
  p.like_count, p.answer_count, p.comment_count, p.save_count, p.view_count,
  p.created_at, p.updated_at, p.edited_at,
  u.display_name  AS author_display_name,
  u.username      AS author_username,
  u.photo_url     AS author_photo_url,
  u.user_type     AS author_user_type,
  u.experience_level AS author_experience,
  pm.brand        AS printer_brand,
  pm.model        AS printer_model,
  pm.tech         AS printer_tech,
  mat.name        AS material_name,
  sym.label       AS symptom_label,
  sym.group_name  AS symptom_group,
  cover.object_path  AS cover_object_path,
  cover.content_type AS cover_content_type
`;

const POST_JOINS = `
  FROM public.posts p
  JOIN public.users u            ON u.id = p.author_id
  LEFT JOIN public.printer_models pm ON pm.id = p.printer_id
  LEFT JOIN public.materials mat     ON mat.id = p.material_id
  LEFT JOIN public.symptoms sym      ON sym.id = p.symptom_id
  LEFT JOIN LATERAL (
    -- The card's picture: the first committed attachment, so a feed draws the post's
    -- own photo without a second request per card. One row per post at most, so this
    -- never multiplies the listing; it reads media_assets_entity_type_entity_id_idx.
    SELECT ma.object_path, ma.content_type
      FROM public.media_assets ma
     WHERE ma.entity_type = 'post' AND ma.entity_id = p.id AND ma.status = 'committed'
     ORDER BY ma.created_at ASC, ma.id ASC
     LIMIT 1
  ) cover ON TRUE
`;

/**
 * Engagement weighting for `sort=top`.
 *
 * An answer is worth more than a like because answering is the expensive act and the
 * one the product exists for. Kept as a single expression so the keyset cursor can
 * compare against exactly what the ORDER BY used.
 */
const TOP_SCORE = '(p.like_count * 3 + p.answer_count * 5 + p.comment_count * 2 + p.save_count * 4)';

export function makePostDb({ one = queryOne, many = queryMany, run = query } = {}) {
  /**
   * Builds the shared WHERE for every listing.
   * Returns the fragments plus the values array it has appended to.
   */
  function buildFilters(filter, values) {
    const where = ['p.deleted_at IS NULL', "u.status = 'active'"];

    const eq = (column, value, cast = '') => {
      if (value === undefined || value === null || value === '') return;
      values.push(value);
      where.push(`${column} = $${values.length}${cast}`);
    };

    eq('p.type', filter.type);
    eq('p.status', filter.status);
    eq('p.printer_id', filter.printerId);
    eq('p.symptom_id', filter.symptomId);
    eq('p.material_id', filter.materialId);
    eq('p.community_id', filter.communityId, '::UUID');
    eq('p.author_id', filter.authorId, '::UUID');

    if (filter.tag) {
      values.push(filter.tag);
      where.push(`p.tags @> ARRAY[$${values.length}]::TEXT[]`);
    }

    if (filter.q) {
      values.push(filter.q);
      where.push(`p.search_tsv @@ websearch_to_tsquery('english', $${values.length})`);
    }

    // Blocked people disappear in both directions, and a post is listed only for the
    // people it was published for. Both live here so no listing can forget them.
    if (filter.viewerId) {
      values.push(filter.viewerId);
      const viewer = `$${values.length}::UUID`;
      where.push(notBlocked(viewer, 'p.author_id'), postVisibleTo(viewer));
    } else {
      where.push(postVisibleTo());
    }

    return where;
  }

  /** The LEFT JOINs that answer "did I like this, did I save this". */
  function viewerJoins(viewerId, values) {
    if (!viewerId) return { select: 'FALSE AS viewer_liked, FALSE AS viewer_saved', joins: '' };
    values.push(viewerId);
    const param = `$${values.length}`;
    return {
      select: '(pl.user_id IS NOT NULL) AS viewer_liked, (ps.user_id IS NOT NULL) AS viewer_saved',
      joins: `
        LEFT JOIN public.post_likes pl ON pl.post_id = p.id AND pl.user_id = ${param}::UUID
        LEFT JOIN public.post_saves ps ON ps.post_id = p.id AND ps.user_id = ${param}::UUID
      `,
    };
  }

  return {
    async create({
      authorId, communityId, type, title, body, printerId, symptomId, materialId,
      printContext, tags, tried, visibility = 'public',
    }) {
      return one(
        `INSERT INTO public.posts
           (author_id, community_id, type, title, body, printer_id, symptom_id, material_id,
            print_context, tags, tried, visibility)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::JSONB, $10::TEXT[], $11::TEXT[], $12)
         RETURNING id`,
        [
          authorId, communityId ?? null, type, title, body,
          printerId ?? null, symptomId ?? null, materialId ?? null,
          JSON.stringify(printContext ?? {}), tags ?? [], tried ?? [], visibility,
        ],
      );
    },

    /**
     * One post, with its labels and the viewer's state.
     *
     * A post this viewer may not see comes back as null, exactly like one that does not
     * exist. Liking, saving, answering and commenting all start here, so none of them
     * can reach a hidden post either.
     */
    async findById(id, viewerId = null) {
      const values = [id];
      const viewer = viewerJoins(viewerId, values);
      let readable = postVisibleTo();
      if (viewerId) {
        values.push(viewerId);
        const param = `$${values.length}::UUID`;
        readable = `((${postVisibleTo(param)} AND ${notBlocked(param, 'p.author_id')}) OR ${isStaff(param)})`;
      }
      return one(
        `SELECT ${POST_SELECT}, ${viewer.select}
         ${POST_JOINS}
         ${viewer.joins}
         WHERE p.id = $1 AND p.deleted_at IS NULL AND ${readable}`,
        values,
      );
    },

    /** Patch. Only the keys present are touched, so a partial edit cannot blank the rest. */
    async update(id, fields) {
      const allowed = {
        title: 'title',
        body: 'body',
        printerId: 'printer_id',
        symptomId: 'symptom_id',
        materialId: 'material_id',
        printContext: 'print_context',
        tags: 'tags',
        tried: 'tried',
        communityId: 'community_id',
        visibility: 'visibility',
      };

      const sets = [];
      const values = [id];

      for (const [key, column] of Object.entries(allowed)) {
        if (!(key in fields)) continue;
        if (key === 'printContext') {
          values.push(JSON.stringify(fields[key] ?? {}));
          sets.push(`${column} = $${values.length}::JSONB`);
        } else if (key === 'tags' || key === 'tried') {
          values.push(fields[key] ?? []);
          sets.push(`${column} = $${values.length}::TEXT[]`);
        } else {
          values.push(fields[key]);
          sets.push(`${column} = $${values.length}`);
        }
      }

      if (!sets.length) return one('SELECT id FROM public.posts WHERE id = $1', [id]);

      sets.push('updated_at = now()');
      if (fields.markEdited) sets.push('edited_at = now()');

      return one(
        `UPDATE public.posts SET ${sets.join(', ')} WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
        values,
      );
    },

    async softDelete(id) {
      return one(
        `UPDATE public.posts SET deleted_at = now(), updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id, author_id, type`,
        [id],
      );
    },

    /**
     * The one listing. Keyset paging over `(created_at, id)` or `(score, created_at, id)`
     * depending on the sort, so the cursor compares exactly what the ORDER BY used.
     */
    async list(filter = {}) {
      const values = [];
      const viewer = viewerJoins(filter.viewerId, values);
      const where = buildFilters(filter, values);

      const sortTop = filter.sort === 'top';
      const orderBy = sortTop
        ? `${TOP_SCORE} DESC, p.created_at DESC, p.id DESC`
        : 'p.created_at DESC, p.id DESC';

      if (filter.cursor) {
        if (sortTop) {
          values.push(filter.cursor.score, filter.cursor.createdAt, filter.cursor.id);
          const n = values.length;
          where.push(
            `(${TOP_SCORE}, p.created_at, p.id) < ($${n - 2}::INTEGER, $${n - 1}::TIMESTAMPTZ, $${n}::UUID)`,
          );
        } else {
          values.push(filter.cursor.createdAt, filter.cursor.id);
          const n = values.length;
          where.push(`(p.created_at, p.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
        }
      }

      values.push(filter.limit ?? 21);

      return many(
        `SELECT ${POST_SELECT}, ${viewer.select}, ${TOP_SCORE} AS score
         ${POST_JOINS}
         ${viewer.joins}
         WHERE ${where.join(' AND ')}
         ORDER BY ${orderBy}
         LIMIT $${values.length}`,
        values,
      );
    },

    /**
     * The personalised Home feed.
     *
     * Three sources, OR'd: people you follow, machines you own, and your own posts. A
     * person who follows nobody and owns nothing still gets a feed — it falls back to
     * everything recent — because an empty Home on day one is how an app loses someone
     * before they have posted anything.
     */
    async listFeed({ viewerId, limit = 21, cursor = null }) {
      const values = [viewerId];
      const viewer = viewerJoins(viewerId, values);
      const where = buildFilters({ viewerId }, values);

      where.push(`(
        p.author_id = $1::UUID
        OR EXISTS (SELECT 1 FROM public.follows f WHERE f.follower_id = $1::UUID AND f.followee_id = p.author_id)
        OR (p.printer_id IS NOT NULL AND EXISTS (
              SELECT 1 FROM public.user_printers up
               WHERE up.user_id = $1::UUID AND up.printer_id = p.printer_id))
        OR NOT EXISTS (SELECT 1 FROM public.follows f2 WHERE f2.follower_id = $1::UUID)
      )`);

      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(p.created_at, p.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }

      values.push(limit);

      return many(
        `SELECT ${POST_SELECT}, ${viewer.select}
         ${POST_JOINS}
         ${viewer.joins}
         WHERE ${where.join(' AND ')}
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT $${values.length}`,
        values,
      );
    },

    /** `/me/saved` — ordered by when it was saved, not when it was posted. */
    async listSaved({ viewerId, limit = 21, cursor = null }) {
      const values = [viewerId];
      const viewer = viewerJoins(viewerId, values);
      const where = buildFilters({ viewerId }, values);
      where.push('sv.user_id = $1::UUID');

      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(sv.created_at, p.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }

      values.push(limit);

      return many(
        `SELECT ${POST_SELECT}, ${viewer.select}, sv.created_at AS saved_at
         ${POST_JOINS}
         JOIN public.post_saves sv ON sv.post_id = p.id
         ${viewer.joins}
         WHERE ${where.join(' AND ')}
         ORDER BY sv.created_at DESC, p.id DESC
         LIMIT $${values.length}`,
        values,
      );
    },

    /**
     * `/me/activity` — one timeline of posts, answers and comments.
     *
     * A UNION rather than three calls the client stitches: "what have I been doing" is
     * one chronological list, and interleaving it on the phone would mean fetching three
     * pages to render one.
     */
    async listActivity({ userId, filter = 'all', limit = 21, cursor = null }) {
      const values = [userId];
      const parts = [];

      if (filter === 'all' || filter === 'posts') {
        parts.push(`
          SELECT 'post'::TEXT AS kind, p.id, p.id AS post_id, p.title, p.body AS excerpt,
                 p.type, p.status, p.created_at
            FROM public.posts p
           WHERE p.author_id = $1::UUID AND p.deleted_at IS NULL`);
      }
      if (filter === 'all' || filter === 'answers') {
        parts.push(`
          SELECT 'answer'::TEXT AS kind, a.id, a.post_id, p.title, a.body AS excerpt,
                 p.type, p.status, a.created_at
            FROM public.answers a
            JOIN public.posts p ON p.id = a.post_id AND p.deleted_at IS NULL
           WHERE a.author_id = $1::UUID AND a.deleted_at IS NULL`);
      }
      if (filter === 'all' || filter === 'comments') {
        parts.push(`
          SELECT 'comment'::TEXT AS kind, c.id, c.post_id, p.title, c.body AS excerpt,
                 p.type, p.status, c.created_at
            FROM public.comments c
            JOIN public.posts p ON p.id = c.post_id AND p.deleted_at IS NULL
           WHERE c.author_id = $1::UUID AND c.deleted_at IS NULL`);
      }

      let cursorClause = '';
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        cursorClause = `WHERE (created_at, id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`;
      }

      values.push(limit);

      return many(
        `SELECT * FROM (${parts.join(' UNION ALL ')}) AS activity
         ${cursorClause}
         ORDER BY created_at DESC, id DESC
         LIMIT $${values.length}`,
        values,
      );
    },

    // ── Engagement ────────────────────────────────────────────────────────────

    /**
     * Like. `ON CONFLICT DO NOTHING` plus `rowCount` is what makes this idempotent *and*
     * tells the caller whether the counter needs moving — two taps must not count twice.
     */
    async like({ postId, userId }) {
      const result = await run(
        `INSERT INTO public.post_likes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [postId, userId],
      );
      return result.rowCount > 0;
    },

    async unlike({ postId, userId }) {
      const result = await run('DELETE FROM public.post_likes WHERE post_id = $1 AND user_id = $2', [postId, userId]);
      return result.rowCount > 0;
    },

    async save({ postId, userId }) {
      const result = await run(
        `INSERT INTO public.post_saves (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [postId, userId],
      );
      return result.rowCount > 0;
    },

    async unsave({ postId, userId }) {
      const result = await run('DELETE FROM public.post_saves WHERE post_id = $1 AND user_id = $2', [postId, userId]);
      return result.rowCount > 0;
    },

    /** Deduped per person per day by the primary key; the second view today is a no-op. */
    async recordView({ postId, userId }) {
      const result = await run(
        `INSERT INTO public.post_views (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [postId, userId],
      );
      return result.rowCount > 0;
    },

    /**
     * Moves the denormalised counters by a delta.
     * `GREATEST(0, …)` clamps rather than failing: a double-decrement from a retry
     * should not take someone's action down with it.
     */
    async adjustCounters(postId, deltas) {
      const columns = ['like_count', 'answer_count', 'comment_count', 'save_count', 'view_count'];
      const map = {
        likes: 'like_count',
        answers: 'answer_count',
        comments: 'comment_count',
        saves: 'save_count',
        views: 'view_count',
      };

      const sets = [];
      const values = [postId];

      for (const [key, column] of Object.entries(map)) {
        if (!(key in deltas)) continue;
        values.push(deltas[key]);
        sets.push(`${column} = GREATEST(0, ${column} + $${values.length})`);
      }
      if (!sets.length) return null;
      void columns;

      return one(
        `UPDATE public.posts SET ${sets.join(', ')}, updated_at = now()
          WHERE id = $1
          RETURNING id, like_count, answer_count, comment_count, save_count, view_count`,
        values,
      );
    },

    // ── Solving ───────────────────────────────────────────────────────────────

    async setAcceptedAnswer({ postId, answerId }) {
      return one(
        `UPDATE public.posts
            SET accepted_answer_id = $2, status = 'solved', updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL AND type = 'question'
          RETURNING id, accepted_answer_id, status`,
        [postId, answerId],
      );
    },

    async clearAcceptedAnswer(postId) {
      return one(
        `UPDATE public.posts
            SET accepted_answer_id = NULL, status = 'open', updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id, accepted_answer_id, status`,
        [postId],
      );
    },

    // ── Discovery ─────────────────────────────────────────────────────────────

    /**
     * Explore's "Fixes" tab: solved questions paired with the answer that solved them.
     *
     * The accepted answer is joined in rather than fetched per row — the whole value of
     * this screen is reading the fix without opening the thread.
     */
    async listFixes({ group = null, printerId = null, symptomId = null, limit = 20, viewerId = null }) {
      const values = [];
      const viewer = viewerJoins(viewerId, values);
      const where = buildFilters({ viewerId, status: 'solved', type: 'question' }, values);
      where.push('p.accepted_answer_id IS NOT NULL');

      if (group) {
        values.push(group);
        where.push(`sym.group_name = $${values.length}`);
      }
      if (printerId) {
        values.push(printerId);
        where.push(`p.printer_id = $${values.length}`);
      }
      if (symptomId) {
        values.push(symptomId);
        where.push(`p.symptom_id = $${values.length}`);
      }

      values.push(limit);

      return many(
        `SELECT ${POST_SELECT}, ${viewer.select},
                acc.id      AS fix_answer_id,
                acc.body    AS fix_body,
                acc.vote_count AS fix_vote_count,
                fu.display_name AS fix_author_display_name,
                fu.username     AS fix_author_username,
                fu.photo_url    AS fix_author_photo_url
         ${POST_JOINS}
         JOIN public.answers acc ON acc.id = p.accepted_answer_id AND acc.deleted_at IS NULL
         JOIN public.users fu    ON fu.id = acc.author_id
         ${viewer.joins}
         WHERE ${where.join(' AND ')}
         ORDER BY p.created_at DESC
         LIMIT $${values.length}`,
        values,
      );
    },

    /**
     * The composer's live "this may already be solved" hint.
     *
     * Ranked: same symptom first, then same printer, then text similarity. Showing a
     * person the existing answer before they post is the cheapest possible way to
     * answer a question — and the only one that costs nobody any time.
     */
    async findSimilarSolved({
      symptomId = null, printerId = null, materialId = null, text = null, limit = 3, viewerId = null,
    }) {
      const values = [];

      const symptomParam = (() => {
        values.push(symptomId);
        return `$${values.length}`;
      })();
      const printerParam = (() => {
        values.push(printerId);
        return `$${values.length}`;
      })();
      const materialParam = (() => {
        values.push(materialId);
        return `$${values.length}`;
      })();
      const textParam = (() => {
        values.push(text && text.trim() ? text.trim() : null);
        return `$${values.length}`;
      })();

      const score = `(
        (CASE WHEN ${symptomParam}::TEXT IS NOT NULL AND p.symptom_id = ${symptomParam}::TEXT THEN 40 ELSE 0 END) +
        (CASE WHEN ${printerParam}::TEXT IS NOT NULL AND p.printer_id = ${printerParam}::TEXT THEN 20 ELSE 0 END) +
        (CASE WHEN ${materialParam}::TEXT IS NOT NULL AND p.material_id = ${materialParam}::TEXT THEN 10 ELSE 0 END) +
        (CASE WHEN ${textParam}::TEXT IS NOT NULL
              THEN (ts_rank(p.search_tsv, websearch_to_tsquery('english', ${textParam}::TEXT)) * 100)::INTEGER
              ELSE 0 END)
      )`;

      let readable = postVisibleTo();
      if (viewerId) {
        values.push(viewerId);
        const param = `$${values.length}::UUID`;
        readable = `${postVisibleTo(param)} AND ${notBlocked(param, 'p.author_id')}`;
      }

      values.push(limit);

      return many(
        `SELECT p.id, p.title, p.status, p.answer_count, p.like_count, p.created_at,
                p.symptom_id, p.printer_id, p.material_id,
                sym.label AS symptom_label,
                acc.body  AS fix_body,
                acc.id    AS fix_answer_id,
                ${score}  AS match_score
           FROM public.posts p
           JOIN public.users u ON u.id = p.author_id
           LEFT JOIN public.symptoms sym ON sym.id = p.symptom_id
           JOIN public.answers acc ON acc.id = p.accepted_answer_id AND acc.deleted_at IS NULL
          WHERE p.deleted_at IS NULL
            AND p.status = 'solved'
            AND ${readable}
            AND ${score} > 0
          ORDER BY match_score DESC, p.like_count DESC, p.created_at DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    /**
     * Trending tags: how often a tag appeared on a post in the window.
     *
     * `UNNEST` over a bounded window rather than a maintained counter table — at this
     * size it is a millisecond, and a counter table that can drift is not worth owning
     * until it is not.
     */
    async listTrendingTags({ days = 14, limit = 20 } = {}) {
      return many(
        `SELECT tag, COUNT(*)::INTEGER AS post_count
           FROM public.posts p
           JOIN public.users u ON u.id = p.author_id
          CROSS JOIN UNNEST(p.tags) AS tag
          WHERE p.deleted_at IS NULL
            AND ${postVisibleTo()}
            AND p.created_at > now() - make_interval(days => $1)
          GROUP BY tag
          ORDER BY post_count DESC, tag ASC
          LIMIT $2`,
        [days, limit],
      );
    },

    /** Liked/saved for a set of posts the caller already has. */
    async getViewerState({ postIds, viewerId }) {
      if (!viewerId || !postIds?.length) return [];
      return many(
        `SELECT p.id AS post_id,
                (pl.user_id IS NOT NULL) AS viewer_liked,
                (ps.user_id IS NOT NULL) AS viewer_saved
           FROM public.posts p
           LEFT JOIN public.post_likes pl ON pl.post_id = p.id AND pl.user_id = $2::UUID
           LEFT JOIN public.post_saves ps ON ps.post_id = p.id AND ps.user_id = $2::UUID
          WHERE p.id = ANY($1::UUID[])`,
        [postIds, viewerId],
      );
    },
  };
}

export const postDb = makePostDb();
