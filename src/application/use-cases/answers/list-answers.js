/**
 * A question's answers.
 *
 * `accepted-first` is the default: someone opening a solved question wants the fix, not
 * the most upvoted argument about it.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { answerMapper } from '../../mappers/index.js';

export function makeListAnswers({ answerRepository, postRepository }) {
  return withDomainErrors(async function listAnswers({
    postId,
    sort = 'accepted-first',
    viewerId = null,
    limit = 50,
    cursor = null,
  }) {
    // The thread is only as readable as the post it hangs off.
    if (!(await postRepository.findById(postId, viewerId))) throw new NotFoundError('Post');

    const rows = await answerRepository.listForPost({ postId, sort, viewerId, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({ createdAt: row.created_at, id: row.id }));
    return { items: items.map((row) => answerMapper.toApiAnswer(row, { viewerId })), nextCursor };
  });
}
