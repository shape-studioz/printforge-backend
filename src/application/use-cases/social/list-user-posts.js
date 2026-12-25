/**
 * A profile's tabs: their questions, their showcases, their answers.
 *
 * `saved` is deliberately not reachable here — a saved list is private, and it is
 * served only from `/me/saved`. Letting a `tab` parameter decide that would make one
 * typo in a route the difference between private and public.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { PostType } from '../../../domain/constants/post.js';
import { postMapper, answerMapper } from '../../mappers/index.js';

export function makeListUserPosts({ postRepository, answerRepository, publicUrl }) {
  return withDomainErrors(async function listUserPosts({
    userId,
    tab = 'posts',
    viewerId = null,
    limit = 20,
    cursor = null,
  }) {
    if (tab === 'answers') {
      const rows = await answerRepository.listByAuthor({ authorId: userId, viewerId, limit: limit + 1, cursor });
      const { items, nextCursor } = buildPage(rows, limit, (row) => ({ createdAt: row.created_at, id: row.id }));
      return { items: items.map(answerMapper.toApiAnswerWithPost), nextCursor };
    }

    const rows = await postRepository.list({
      authorId: userId,
      type: tab === 'prints' ? PostType.SHOWCASE : tab === 'posts' ? PostType.QUESTION : null,
      viewerId,
      sort: 'recent',
      limit: limit + 1,
      cursor,
    });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({ createdAt: row.created_at, id: row.id }));
    return { items: items.map((row) => postMapper.toApiPostCard(row, { viewerId, publicUrl })), nextCursor };
  });
}
