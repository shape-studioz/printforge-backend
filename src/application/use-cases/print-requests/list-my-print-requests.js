/** Both sides of "mine": jobs I posted, and jobs I won. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeListMyPrintRequests({ printRequestRepository }) {
  return withDomainErrors(async function listMyPrintRequests({
    userId,
    role = 'requester',
    status = null,
    limit = 20,
    cursor = null,
  }) {
    const rows =
      role === 'maker'
        ? await printRequestRepository.listForMaker({ makerId: userId, limit: limit + 1, cursor })
        : await printRequestRepository.listForRequester({
            requesterId: userId,
            status,
            limit: limit + 1,
            cursor,
          });

    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      createdAt: row.created_at,
      id: row.id,
    }));
    return {
      items: items.map((row) => printRequestMapper.toApiRequestCard(row, { viewerId: userId })),
      nextCursor,
    };
  });
}
