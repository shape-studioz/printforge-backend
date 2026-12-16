/** Answer rows → the wire. */
import { makeAnswer } from '../../domain/entities/answer.entity.js';
import { toApiAuthor } from './post.mapper.js';

export function toDomainAnswer(row) {
  if (!row) return null;
  return makeAnswer({
    id: row.id,
    postId: row.post_id,
    authorId: row.author_id,
    body: row.body,
    voteCount: row.vote_count ?? 0,
    isAccepted: Boolean(row.is_accepted),
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
    editedAt: row.edited_at ?? null,
    deletedAt: row.deleted_at ?? null,
  });
}

export function toApiAnswer(row, { viewerId = null, media = [] } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    postId: row.post_id,
    body: row.body,
    votes: row.vote_count ?? 0,
    isAccepted: Boolean(row.is_accepted),
    author: toApiAuthor(row),
    media,
    viewer: {
      // -1, 0 or 1 — the client needs to know which arrow is lit, not just that one is.
      vote: row.viewer_vote ?? 0,
      isAuthor: Boolean(viewerId) && row.author_id === viewerId,
    },
    createdAt: row.created_at,
    editedAt: row.edited_at ?? null,
  };
}

/** A profile's "Answers" tab: the answer, with enough of its question to be clickable. */
export function toApiAnswerWithPost(row) {
  return {
    id: row.id,
    postId: row.post_id,
    excerpt: String(row.body ?? '').slice(0, 280),
    votes: row.vote_count ?? 0,
    isAccepted: Boolean(row.is_accepted),
    post: { id: row.post_id, title: row.post_title, type: row.post_type, status: row.post_status },
    createdAt: row.created_at,
  };
}
