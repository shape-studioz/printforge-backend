/**
 * The offers on a request — requester only.
 *
 * A maker reading the other bids would undercut them, and a board where the lowest
 * price is public is a board that only ever has one price.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeListOffers({ printRequestRepository }) {
  return withDomainErrors(async function listOffers({ requestId, user, limit = 50, cursor = null }) {
    const row = await printRequestRepository.findById(requestId);
    if (!row) throw new NotFoundError('Print request');

    const request = printRequestMapper.toDomainRequest(row);
    if (!request.canBeEditedBy(user)) {
      throw new ForbiddenError('Only the person who asked can see the offers.', 'NOT_REQUEST_OWNER');
    }

    const rows = await printRequestRepository.listOffers({ requestId, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (o) => ({ priceCents: o.price_cents, id: o.id }));
    return { items: items.map((o) => printRequestMapper.toApiOffer(o, { viewerId: user.id })), nextCursor };
  });
}
