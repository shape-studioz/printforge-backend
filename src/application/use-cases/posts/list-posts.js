/**
 * The one listing behind Home, both Explore tabs, a community feed, a profile tab and
 * search.
 *
 * They differ only in which filters are set, so they are one use case. Six near-identical
 * ones would be six copies of the same keyset paging, and five of them would drift.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { postMapper } from '../../mappers/index.js';

export function makeListPosts({ postRepository, publicUrl }) {
  return withDomainErrors(async function listPosts(filter = {}) {
    const limit = filter.limit ?? 20;
    const rows = await postRepository.list({ ...filter, limit: limit + 1 });

    const { items, nextCursor } = buildPage(rows, limit, (row) =>
      filter.sort === 'top'
        ? { score: row.score, createdAt: row.created_at, id: row.id }
        : { createdAt: row.created_at, id: row.id },
    );

    return {
      items: items.map((row) => postMapper.toApiPostCard(row, { viewerId: filter.viewerId, publicUrl })),
      nextCursor,
    };
  });
}
