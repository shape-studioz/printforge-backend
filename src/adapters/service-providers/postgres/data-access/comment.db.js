/** Comments and comment likes, as SQL. */
import { query, queryOne, queryMany } from '../pool.js';
import { notBlocked } from './visibility.js';

const COMMENT_SELECT = `
  c.id, c.post_id, c.answer_id, c.parent_comment_id, c.author_id, c.body,
  c.like_count, c.created_at, c.updated_at, c.edited_at,
  u.display_name AS author_display_name,
  u.username     AS author_username,
  u.photo_url    AS author_photo_url
`;

export function makeCommentDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    async create({ postId, answerId, parentCommentId, authorId, body }) {
      return one(
        `INSERT INTO public.comments (post_id, answer_id, parent_comment_id, author_id, body)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [postId, answerId ?? null, parentCommentId ?? null, authorId, body],
      );
    },

    async findById(id, viewerId = null) {
      return one(
        `SELECT ${COMMENT_SELECT}, (cl.user_id IS NOT NULL) AS viewer_liked
           FROM public.comments c
           JOIN public.users u ON u.id = c.author_id
           LEFT JOIN public.comment_likes cl ON cl.comment_id = c.id AND cl.user_id = $2::UUID
          WHERE c.id = $1 AND c.deleted_at IS NULL`,
        [id, viewerId],
      );
    },

    async update(id, { body, markEdited = false }) {
      const sets = ['body = $2', 'updated_at = now()'];
      if (markEdited) sets.push('edited_at = now()');
      return one(
        `UPDATE public.comments SET ${sets.join(', ')} WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
        [id, body],
      );
    },

    async softDelete(id) {
      return one(
        `UPDATE public.comments SET deleted_at = now(), updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id, post_id, author_id`,
        [id],
      );
    },

    /**
     * A post's comments, oldest first — a conversation reads downward, and a cursor that
     * walks forward means a new comment arriving does not shuffle what you are reading.
     */
    async listForPost({ postId, answerId = null, viewerId = null, limit = 51, cursor = null }) {
      const values = [postId, viewerId];
      const where = ['c.post_id = $1', 'c.deleted_at IS NULL', notBlocked('$2::UUID', 'c.author_id')];

      if (answerId) {
        values.push(answerId);
        where.push(`c.answer_id = $${values.length}`);
      }
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(c.created_at, c.id) > ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${COMMENT_SELECT}, (cl.user_id IS NOT NULL) AS viewer_liked
           FROM public.comments c
           JOIN public.users u ON u.id = c.author_id
           LEFT JOIN public.comment_likes cl ON cl.comment_id = c.id AND cl.user_id = $2::UUID
          WHERE ${where.join(' AND ')}
          ORDER BY c.created_at ASC, c.id ASC
          LIMIT $${values.length}`,
        values,
      );
    },

    async listByAuthor({ authorId, limit = 21, cursor = null }) {
      const values = [authorId];
      const where = ['c.author_id = $1', 'c.deleted_at IS NULL', 'p.deleted_at IS NULL'];
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(c.created_at, c.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT c.id, c.post_id, c.body, c.like_count, c.created_at, p.title AS post_title
           FROM public.comments c
           JOIN public.posts p ON p.id = c.post_id
          WHERE ${where.join(' AND ')}
          ORDER BY c.created_at DESC, c.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async like({ commentId, userId }) {
      const result = await run(
        'INSERT INTO public.comment_likes (comment_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [commentId, userId],
      );
      if (result.rowCount > 0) {
        await run('UPDATE public.comments SET like_count = like_count + 1 WHERE id = $1', [commentId]);
      }
      return result.rowCount > 0;
    },

    async unlike({ commentId, userId }) {
      const result = await run('DELETE FROM public.comment_likes WHERE comment_id = $1 AND user_id = $2', [
        commentId,
        userId,
      ]);
      if (result.rowCount > 0) {
        await run('UPDATE public.comments SET like_count = GREATEST(0, like_count - 1) WHERE id = $1', [commentId]);
      }
      return result.rowCount > 0;
    },

    async getViewerLikes({ commentIds, viewerId }) {
      if (!viewerId || !commentIds?.length) return [];
      return many(
        'SELECT comment_id FROM public.comment_likes WHERE user_id = $1 AND comment_id = ANY($2::UUID[])',
        [viewerId, commentIds],
      );
    },
  };
}

export const commentDb = makeCommentDb();
