/** The board, with its filters and its "near me". */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeListPrintRequests({ printRequestRepository }) {
  return withDomainErrors(async function listPrintRequests(filter = {}) {
    const limit = filter.limit ?? 20;
    const rows = await printRequestRepository.list({ ...filter, limit: limit + 1 });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      createdAt: row.created_at,
      id: row.id,
    }));
    return {
      items: items.map((row) => printRequestMapper.toApiRequestCard(row, { viewerId: filter.viewerId })),
      nextCursor,
    };
  });
}
