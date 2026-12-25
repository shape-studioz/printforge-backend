/**
 * Like or unlike a comment.
 *
 * Idempotent in both directions: a double tap on a flaky connection must not double the
 * count, and the repository reports whether the row actually moved.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeSetCommentLike({ commentRepository, postRepository }) {
  return withDomainErrors(async function setCommentLike({ commentId, userId, liked }) {
    const row = await commentRepository.findById(commentId, userId);
    if (!row || !(await postRepository.findById(row.post_id, userId))) throw new NotFoundError('Comment');

    const changed = liked
      ? await commentRepository.like({ commentId, userId })
      : await commentRepository.unlike({ commentId, userId });

    const likes = Number(row.like_count ?? 0) + (changed ? (liked ? 1 : -1) : 0);
    return { commentId, liked, likes: Math.max(0, likes) };
  });
}
