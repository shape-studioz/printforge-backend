/**
 * One request.
 *
 * The requester gets the offers; a maker gets only their own. That split is done by the
 * mapper, which is the only shape this payload has — a response that never carries the
 * other offers cannot leak them by accident.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeGetPrintRequest({ printRequestRepository, listEntityMedia }) {
  return withDomainErrors(async function getPrintRequest({ requestId, viewerId = null }) {
    const row = await printRequestRepository.findById(requestId);
    if (!row) throw new NotFoundError('Print request');

    const isRequester = row.requester_id === viewerId;
    const offers = isRequester ? await printRequestRepository.listOffers({ requestId, limit: 50 }) : null;
    const myOffer =
      !isRequester && viewerId
        ? await printRequestRepository.findOfferByMaker({ requestId, makerId: viewerId })
        : null;

    const media = await listEntityMedia({ entityType: 'print_request', entityId: requestId });

    return {
      ...printRequestMapper.toApiRequest(row, { viewerId, offers, myOffer }),
      media,
    };
  });
}
