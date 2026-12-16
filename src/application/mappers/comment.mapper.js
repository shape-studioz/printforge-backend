/** Comment rows → the wire. */
import { makeComment } from '../../domain/entities/comment.entity.js';
import { toApiAuthor } from './post.mapper.js';

export function toDomainComment(row) {
  if (!row) return null;
  return makeComment({
    id: row.id,
    postId: row.post_id,
    answerId: row.answer_id ?? null,
    parentCommentId: row.parent_comment_id ?? null,
    authorId: row.author_id,
    body: row.body,
    likeCount: row.like_count ?? 0,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
    editedAt: row.edited_at ?? null,
    deletedAt: row.deleted_at ?? null,
  });
}

export function toApiComment(row, { viewerId = null } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    postId: row.post_id,
    answerId: row.answer_id ?? null,
    parentCommentId: row.parent_comment_id ?? null,
    body: row.body,
    likes: row.like_count ?? 0,
    author: toApiAuthor(row),
    viewer: {
      liked: Boolean(row.viewer_liked),
      isAuthor: Boolean(viewerId) && row.author_id === viewerId,
    },
    createdAt: row.created_at,
    editedAt: row.edited_at ?? null,
  };
}
