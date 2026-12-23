/** `/me/saved`, ordered by when it was saved rather than when it was written. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { postMapper } from '../../mappers/index.js';

export function makeListSavedPosts({ postRepository, publicUrl }) {
  return withDomainErrors(async function listSavedPosts({ viewerId, limit = 20, cursor = null }) {
    const rows = await postRepository.listSaved({ viewerId, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({ createdAt: row.saved_at, id: row.id }));
    return { items: items.map((row) => postMapper.toApiPostCard(row, { viewerId, publicUrl })), nextCursor };
  });
}
