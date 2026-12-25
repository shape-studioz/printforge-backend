/**
 * Answers and votes, as SQL.
 *
 * `castVote` is one statement doing an upsert and reporting what changed, because the
 * counter adjustment depends on the *previous* value: switching an up-vote to a
 * down-vote moves the count by two, not one. Reading then writing loses that race the
 * moment two devices vote together.
 */
import { query, queryOne, queryMany } from '../pool.js';
import { postVisibleTo, notBlocked } from './visibility.js';

const ANSWER_SELECT = `
  a.id, a.post_id, a.author_id, a.body, a.vote_count,
  a.created_at, a.updated_at, a.edited_at,
  (p.accepted_answer_id = a.id) AS is_accepted,
  u.display_name AS author_display_name,
  u.username     AS author_username,
  u.photo_url    AS author_photo_url,
  u.user_type    AS author_user_type,
  u.experience_level AS author_experience
`;

export function makeAnswerDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    async create({ postId, authorId, body }) {
      return one(
        `INSERT INTO public.answers (post_id, author_id, body) VALUES ($1, $2, $3) RETURNING id`,
        [postId, authorId, body],
      );
    },

    async findById(id, viewerId = null) {
      const values = [id, viewerId];
      return one(
        `SELECT ${ANSWER_SELECT},
                COALESCE(v.value, 0) AS viewer_vote
           FROM public.answers a
           JOIN public.posts p ON p.id = a.post_id
           JOIN public.users u ON u.id = a.author_id
           LEFT JOIN public.answer_votes v ON v.answer_id = a.id AND v.user_id = $2::UUID
          WHERE a.id = $1 AND a.deleted_at IS NULL`,
        values,
      );
    },

    async update(id, { body, markEdited = false }) {
      const sets = ['body = $2', 'updated_at = now()'];
      if (markEdited) sets.push('edited_at = now()');
      return one(
        `UPDATE public.answers SET ${sets.join(', ')} WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
        [id, body],
      );
    },

    async softDelete(id) {
      return one(
        `UPDATE public.answers SET deleted_at = now(), updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id, post_id, author_id`,
        [id],
      );
    },

    /**
     * A thread's answers.
     *
     * `accepted-first` puts the accepted answer at the top whatever its score. Someone
     * opening a solved question wants the fix, not the most upvoted argument about it.
     */
    async listForPost({ postId, sort = 'accepted-first', viewerId = null, limit = 51, cursor = null }) {
      const values = [postId, viewerId];
      const where = ['a.post_id = $1', 'a.deleted_at IS NULL', notBlocked('$2::UUID', 'a.author_id')];

      const orderBy = {
        'accepted-first': '(p.accepted_answer_id = a.id) DESC, a.vote_count DESC, a.created_at ASC, a.id ASC',
        votes: 'a.vote_count DESC, a.created_at ASC, a.id ASC',
        recent: 'a.created_at DESC, a.id DESC',
      }[sort] ?? '(p.accepted_answer_id = a.id) DESC, a.vote_count DESC, a.created_at ASC, a.id ASC';

      if (cursor && sort === 'recent') {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(a.created_at, a.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }

      values.push(limit);

      return many(
        `SELECT ${ANSWER_SELECT},
                COALESCE(v.value, 0) AS viewer_vote
           FROM public.answers a
           JOIN public.posts p ON p.id = a.post_id
           JOIN public.users u ON u.id = a.author_id
           LEFT JOIN public.answer_votes v ON v.answer_id = a.id AND v.user_id = $2::UUID
          WHERE ${where.join(' AND ')}
          ORDER BY ${orderBy}
          LIMIT $${values.length}`,
        values,
      );
    },

    /**
     * Someone's answers, on the posts this viewer can see. A private account's answers are
     * for its followers, the same as its posts.
     */
    async listByAuthor({ authorId, viewerId = null, limit = 21, cursor = null }) {
      const values = [authorId, viewerId];
      const where = [
        'a.author_id = $1', 'a.deleted_at IS NULL', 'p.deleted_at IS NULL',
        `(NOT au.is_private OR au.id = $2::UUID OR EXISTS (
            SELECT 1 FROM public.follows af WHERE af.follower_id = $2::UUID AND af.followee_id = au.id))`,
        notBlocked('$2::UUID', 'a.author_id'),
        notBlocked('$2::UUID', 'p.author_id'),
        postVisibleTo('$2::UUID'),
      ];

      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(a.created_at, a.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT a.id, a.post_id, a.body, a.vote_count, a.created_at,
                (p.accepted_answer_id = a.id) AS is_accepted,
                p.title AS post_title, p.type AS post_type, p.status AS post_status
           FROM public.answers a
           JOIN public.posts p ON p.id = a.post_id
           JOIN public.users u ON u.id = p.author_id
           JOIN public.users au ON au.id = a.author_id
          WHERE ${where.join(' AND ')}
          ORDER BY a.created_at DESC, a.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async countForPost(postId) {
      const row = await one(
        'SELECT COUNT(*)::INTEGER AS count FROM public.answers WHERE post_id = $1 AND deleted_at IS NULL',
        [postId],
      );
      return row?.count ?? 0;
    },

    /**
     * Cast, change or withdraw a vote, and report the delta the counter needs.
     *
     * One statement: the CTE deletes on withdrawal or upserts otherwise, and returns the
     * previous value so the caller can move `vote_count` by `new - old` without a second
     * read. `value = 0` is a withdrawal, not a third opinion.
     */
    async castVote({ answerId, userId, value }) {
      if (value === 0) {
        const removed = await one(
          `DELETE FROM public.answer_votes
            WHERE answer_id = $1 AND user_id = $2
            RETURNING value AS previous_value`,
          [answerId, userId],
        );
        return { previousValue: removed?.previous_value ?? 0, newValue: 0 };
      }

      const row = await one(
        `WITH existing AS (
           SELECT value FROM public.answer_votes WHERE answer_id = $1 AND user_id = $2
         ), upserted AS (
           INSERT INTO public.answer_votes (answer_id, user_id, value)
           VALUES ($1, $2, $3)
           ON CONFLICT (answer_id, user_id) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
           RETURNING value
         )
         SELECT COALESCE((SELECT value FROM existing), 0) AS previous_value,
                (SELECT value FROM upserted) AS new_value`,
        [answerId, userId, value],
      );
      return { previousValue: row.previous_value, newValue: row.new_value };
    },

    async findVote({ answerId, userId }) {
      return one('SELECT value FROM public.answer_votes WHERE answer_id = $1 AND user_id = $2', [answerId, userId]);
    },

    async getViewerVotes({ answerIds, viewerId }) {
      if (!viewerId || !answerIds?.length) return [];
      return many(
        'SELECT answer_id, value FROM public.answer_votes WHERE user_id = $1 AND answer_id = ANY($2::UUID[])',
        [viewerId, answerIds],
      );
    },

    /** Moves `vote_count` by a delta, clamped at nothing — a score may legitimately go negative. */
    async adjustVoteCount(answerId, delta) {
      return one(
        `UPDATE public.answers SET vote_count = vote_count + $2, updated_at = now()
          WHERE id = $1
          RETURNING id, vote_count`,
        [answerId, delta],
      );
    },

    _run: run,
  };
}

export const answerDb = makeAnswerDb();
