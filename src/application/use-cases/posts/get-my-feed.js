/**
 * Home.
 *
 * Posts from people you follow, about machines you own, or your own — and, for someone
 * who follows nobody yet, everything recent. A blank Home on day one is how an app
 * loses a person before they have posted anything, so the fallback is deliberate rather
 * than an accident of the query.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { postMapper } from '../../mappers/index.js';

export function makeGetMyFeed({ postRepository, publicUrl }) {
  return withDomainErrors(async function getMyFeed({ viewerId, limit = 20, cursor = null }) {
    const rows = await postRepository.listFeed({ viewerId, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({ createdAt: row.created_at, id: row.id }));
    return {
      items: items.map((row) => postMapper.toApiPostCard(row, { viewerId, publicUrl })),
      nextCursor,
    };
  });
}
