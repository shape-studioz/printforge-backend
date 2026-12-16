/**
 * Bid on a request.
 *
 * One live offer per maker per request, enforced by a unique partial index as well as
 * by this check: without it a maker can bid five times, fill the requester's screen,
 * and make the offer count meaningless.
 *
 * Making an offer moves an `open` request to `in_discussion`, which is what puts it in
 * front of the requester as something to answer.
 */
import { NotFoundError, ConflictError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makePrintOffer } from '../../../domain/entities/print-offer.entity.js';
import { assertAcceptsOffers } from '../../../domain/entities/print-request.entity.js';
import { RequestStatus } from '../../../domain/constants/print-request.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeMakeOffer({ printRequestRepository, transaction }) {
  return withDomainErrors(async function makeOffer({ requestId, makerId, price, currency, etaDays, message }) {
    const row = await printRequestRepository.findById(requestId);
    if (!row) throw new NotFoundError('Print request');

    const request = printRequestMapper.toDomainRequest(row);
    assertAcceptsOffers({ request, makerId });

    const existing = await printRequestRepository.findOfferByMaker({ requestId, makerId });
    if (existing) {
      throw new ConflictError('You already have an offer on this job.', 'OFFER_ALREADY_MADE');
    }

    const offer = makePrintOffer({
      requestId,
      makerId,
      price,
      currency: currency ?? request.currency,
      etaDays,
      message,
    });

    const created = await transaction.run(async () => {
      const inserted = await printRequestRepository.createOffer(offer);
      await printRequestRepository.adjustOfferCount(requestId, 1);

      if (request.status === RequestStatus.OPEN) {
        await printRequestRepository.setStatus(requestId, RequestStatus.IN_DISCUSSION);
      }
      return inserted;
    });

    return printRequestMapper.toApiOffer(await printRequestRepository.findOfferById(created.id), {
      viewerId: makerId,
    });
  });
}
