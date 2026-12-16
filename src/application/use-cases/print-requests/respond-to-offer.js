/**
 * Decline an offer (requester) or withdraw one (maker).
 *
 * Both are the same write with a different word and a different person allowed to make
 * it, so they are one use case. A declined or withdrawn offer is kept rather than
 * deleted: the requester should see that someone offered and pulled out, and a maker
 * should not be able to erase a price they quoted.
 */
import { NotFoundError, ForbiddenError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertCanWithdraw } from '../../../domain/entities/print-offer.entity.js';
import { OfferStatus } from '../../../domain/constants/print-request.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeRespondToOffer({ printRequestRepository, transaction }) {
  return withDomainErrors(async function respondToOffer({ offerId, user, action }) {
    const offerRow = await printRequestRepository.findOfferById(offerId);
    if (!offerRow) throw new NotFoundError('Offer');

    const requestRow = await printRequestRepository.findById(offerRow.request_id);
    if (!requestRow) throw new NotFoundError('Print request');

    const request = printRequestMapper.toDomainRequest(requestRow);
    const offer = printRequestMapper.toDomainOffer(offerRow);

    if (action === 'withdraw') {
      assertCanWithdraw({ offer, userId: user.id });
    } else {
      if (!request.isRequester(user.id)) {
        throw new ForbiddenError('Only the person who asked can decline an offer.', 'NOT_REQUEST_OWNER');
      }
      if (offer.status !== OfferStatus.PENDING) {
        throw new BadRequestError('That offer is no longer open.', 'OFFER_NOT_PENDING');
      }
    }

    const status = action === 'withdraw' ? OfferStatus.WITHDRAWN : OfferStatus.DECLINED;

    await transaction.run(async () => {
      await printRequestRepository.setOfferStatus({ offerId, status });
      // The count is of live offers, which is what the board's "3 offers" means.
      await printRequestRepository.adjustOfferCount(request.id, -1);
    });

    return { offerId, status };
  });
}
