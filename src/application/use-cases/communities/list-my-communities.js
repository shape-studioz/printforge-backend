/** The rooms you are in, most recently joined first. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { communityMapper } from '../../mappers/index.js';

export function makeListMyCommunities({ communityRepository }) {
  return withDomainErrors(async function listMyCommunities({ userId, limit = 20, cursor = null }) {
    const rows = await communityRepository.listForUser({
      userId,
      viewerId: userId,
      limit: limit + 1,
      cursor,
    });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      createdAt: row.joined_at,
      id: row.id,
    }));
    return {
      items: items.map((row) => communityMapper.toApiCommunityCard(row, { viewerId: userId })),
      nextCursor,
    };
  });
}
