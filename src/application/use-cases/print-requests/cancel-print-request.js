/**
 * Cancel a job.
 *
 * Cancelling declines every pending offer in the same transaction. Leaving them open
 * would keep makers waiting on a reply to a job that no longer exists — the single most
 * common way a marketplace wastes the time of the people it needs most.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertTransition } from '../../../domain/entities/print-request.entity.js';
import { RequestStatus } from '../../../domain/constants/print-request.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeCancelPrintRequest({ printRequestRepository, auditRepository, transaction }) {
  return withDomainErrors(async function cancelPrintRequest({ requestId, user }, context = {}) {
    const row = await printRequestRepository.findById(requestId);
    if (!row) throw new NotFoundError('Print request');

    const request = printRequestMapper.toDomainRequest(row);
    assertTransition({ request, to: RequestStatus.CANCELLED, userId: user.id });

    await transaction.run(async () => {
      await printRequestRepository.setStatus(requestId, RequestStatus.CANCELLED);
      await printRequestRepository.declineOtherOffers({ requestId, keepOfferId: null });
    });

    await auditRepository.record({
      action: AuditAction.PRINT_REQUEST_CANCELLED,
      actorId: user.id,
      entityType: 'print_request',
      entityId: requestId,
      data: { offers: request.offerCount },
      context,
    });

    return { requestId, status: RequestStatus.CANCELLED };
  });
}
