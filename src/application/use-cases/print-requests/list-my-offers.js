/** A maker's own bids, newest first, each carrying the job it is on. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeListMyOffers({ printRequestRepository }) {
  return withDomainErrors(async function listMyOffers({ makerId, limit = 20, cursor = null }) {
    const rows = await printRequestRepository.listOffersByMaker({ makerId, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (o) => ({ createdAt: o.created_at, id: o.id }));
    return { items: items.map((o) => printRequestMapper.toApiOffer(o, { viewerId: makerId })), nextCursor };
  });
}
