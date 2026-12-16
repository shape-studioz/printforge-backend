/**
 * One chronological timeline of what someone has posted, answered and commented.
 *
 * Interleaved on the server because it is one list on the screen; three endpoints the
 * client stitches would mean three round trips to render one page, and the paging would
 * be wrong at every boundary.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { postMapper } from '../../mappers/index.js';

export function makeListMyActivity({ postRepository }) {
  return withDomainErrors(async function listMyActivity({ userId, filter = 'all', limit = 20, cursor = null }) {
    const rows = await postRepository.listActivity({ userId, filter, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({ createdAt: row.created_at, id: row.id }));
    return { items: items.map(postMapper.toApiActivityItem), nextCursor };
  });
}
