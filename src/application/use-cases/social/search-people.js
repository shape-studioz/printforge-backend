/**
 * The people tab of search.
 *
 * Paged on `(prefix match, followers, id)` — the same tuple the query sorts on, so page
 * two cannot repeat or skip a row the way an OFFSET does when someone gains a follower
 * mid-scroll.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { userMapper } from '../../mappers/index.js';

export function makeSearchPeople({ userRepository }) {
  return withDomainErrors(async function searchPeople({ q, viewerId = null, limit = 20, cursor = null }) {
    const rows = await userRepository.searchPeople({ q, viewerId, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      prefix: Boolean(row.prefix_match),
      followers: Number(row.stat_followers ?? 0),
      id: row.id,
    }));
    return { items: items.map((row) => userMapper.toApiUserCard(row, { viewerId })), nextCursor };
  });
}
