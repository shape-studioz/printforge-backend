/**
 * Pick a maker.
 *
 * One transaction does all of it: the offer is accepted, every other pending offer is
 * declined, and the request records its maker and moves to `accepted`. Any partial
 * version of that is a board showing four makers a job that is already gone.
 */
import { NotFoundError, ForbiddenError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { OfferStatus, RequestStatus } from '../../../domain/constants/print-request.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { NotificationType } from '../../../domain/constants/notification.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeAcceptOffer({
  printRequestRepository,
  auditRepository,
  transaction,
  openConversation = null,
  notify,
  logger = null,
}) {
  return withDomainErrors(async function acceptOffer({ offerId, user }, context = {}) {
    const offerRow = await printRequestRepository.findOfferById(offerId);
    if (!offerRow) throw new NotFoundError('Offer');

    const requestRow = await printRequestRepository.findById(offerRow.request_id);
    if (!requestRow) throw new NotFoundError('Print request');

    const request = printRequestMapper.toDomainRequest(requestRow);
    if (!request.isRequester(user.id)) {
      throw new ForbiddenError('Only the person who asked can accept an offer.', 'NOT_REQUEST_OWNER');
    }
    if (!request.isOpenForOffers()) {
      throw new BadRequestError('This job already has a maker.', 'REQUEST_CLOSED');
    }
    if (offerRow.status !== OfferStatus.PENDING) {
      throw new BadRequestError('That offer is no longer open.', 'OFFER_NOT_PENDING');
    }

    const result = await transaction.run(async () => {
      await printRequestRepository.setOfferStatus({ offerId, status: OfferStatus.ACCEPTED });
      await printRequestRepository.declineOtherOffers({ requestId: request.id, keepOfferId: offerId });
      return printRequestRepository.setAcceptedOffer({
        requestId: request.id,
        offerId,
        makerId: offerRow.maker_id,
        status: RequestStatus.ACCEPTED,
      });
    });

    await auditRepository.record({
      action: AuditAction.PRINT_OFFER_ACCEPTED,
      actorId: user.id,
      entityType: 'print_request',
      entityId: request.id,
      data: { offerId, makerId: offerRow.maker_id, priceCents: offerRow.price_cents },
      context,
    });

    await notify({
      userId: offerRow.maker_id,
      actorId: user.id,
      actorName: requestRow.requester_display_name,
      type: NotificationType.OFFER_ACCEPTED,
      entityType: 'print_request',
      entityId: request.id,
      subject: request.title,
      data: { requestId: request.id, offerId },
    });

    // Everyone else is told they lost, rather than left waiting for a reply.
    for (const other of await printRequestRepository.listOffers({ requestId: request.id, limit: 50 })) {
      if (other.id === offerId || other.status !== 'declined') continue;
      await notify({
        userId: other.maker_id,
        actorId: user.id,
        actorName: requestRow.requester_display_name,
        type: NotificationType.OFFER_DECLINED,
        entityType: 'print_request',
        entityId: request.id,
        subject: request.title,
        data: { requestId: request.id, offerId: other.id },
      });
    }

    // The handoff from the board to a thread. Outside the transaction and never fatal:
    // the job is awarded either way, and a messaging hiccup must not undo that. Both
    // sides can still open the conversation themselves.
    let conversationId = null;
    if (openConversation) {
      try {
        const conversation = await openConversation({
          createdBy: user.id,
          participantIds: [offerRow.maker_id],
          printRequestId: request.id,
        });
        conversationId = conversation?.id ?? null;
      } catch (err) {
        logger?.warn?.({ err, requestId: request.id }, 'could not open the conversation for an accepted offer');
      }
    }

    return {
      requestId: request.id,
      conversationId,
      status: result?.status ?? RequestStatus.ACCEPTED,
      acceptedOfferId: offerId,
      acceptedMakerId: offerRow.maker_id,
    };
  });
}
