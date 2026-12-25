/**
 * A post's comments, or one answer's.
 *
 * Oldest first and paging forward: a conversation reads downward, and a comment
 * arriving mid-scroll must not shuffle what is already on screen.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { commentMapper } from '../../mappers/index.js';

export function makeListComments({ commentRepository, postRepository }) {
  return withDomainErrors(async function listComments({
    postId,
    answerId = null,
    viewerId = null,
    limit = 50,
    cursor = null,
  }) {
    // The thread is only as readable as the post it hangs off.
    if (!(await postRepository.findById(postId, viewerId))) throw new NotFoundError('Post');

    const rows = await commentRepository.listForPost({
      postId,
      answerId,
      viewerId,
      limit: limit + 1,
      cursor,
    });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({ createdAt: row.created_at, id: row.id }));
    return { items: items.map((row) => commentMapper.toApiComment(row, { viewerId })), nextCursor };
  });
}
