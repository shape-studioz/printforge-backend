/** The directory, and its search. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { communityMapper } from '../../mappers/index.js';

export function makeListCommunities({ communityRepository }) {
  return withDomainErrors(async function listCommunities(filter = {}) {
    const limit = filter.limit ?? 20;
    const rows = await communityRepository.list({ ...filter, limit: limit + 1 });

    const { items, nextCursor } = buildPage(rows, limit, (row) =>
      filter.sort === 'recent'
        ? { createdAt: row.created_at, id: row.id }
        : { memberCount: row.member_count, id: row.id },
    );

    return {
      items: items.map((row) => communityMapper.toApiCommunityCard(row, { viewerId: filter.viewerId })),
      nextCursor,
    };
  });
}
