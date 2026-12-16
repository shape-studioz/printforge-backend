/**
 * Walk the job along its ladder.
 *
 * The ladder and who may climb each rung both live in the domain
 * (`assertTransition`), so the app, the API and any future admin tool agree on what
 * comes next. A maker may start printing and mark it done; only the requester may
 * cancel or re-open.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertTransition } from '../../../domain/entities/print-request.entity.js';
import { RequestStatus } from '../../../domain/constants/print-request.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { NotificationType } from '../../../domain/constants/notification.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeSetRequestStatus({
  printRequestRepository,
  userRepository,
  auditRepository,
  transaction,
  notify,
}) {
  return withDomainErrors(async function setRequestStatus({ requestId, user, status }, context = {}) {
    const row = await printRequestRepository.findById(requestId);
    if (!row) throw new NotFoundError('Print request');

    const request = printRequestMapper.toDomainRequest(row);
    assertTransition({ request, to: status, userId: user.id });

    const result = await transaction.run(async () => {
      const updated = await printRequestRepository.setStatus(requestId, status);

      // A finished job is the one thing on this board worth counting: it is what the
      // `prints` number on a maker's profile means.
      if (status === RequestStatus.COMPLETED && request.acceptedMakerId) {
        await userRepository.bumpStats(request.acceptedMakerId, { prints: 1 });
      }
      return updated;
    });

    await auditRepository.record({
      action: AuditAction.PRINT_REQUEST_STATUS_CHANGED,
      actorId: user.id,
      entityType: 'print_request',
      entityId: requestId,
      data: { from: request.status, to: status },
      context,
    });

    // Whoever did not press the button hears about it.
    const other = user.id === request.requesterId ? request.acceptedMakerId : request.requesterId;
    const actor = await userRepository.findById(user.id);
    await notify({
      userId: other,
      actorId: user.id,
      actorName: actor?.display_name,
      type: NotificationType.REQUEST_STATUS_CHANGED,
      entityType: 'print_request',
      entityId: requestId,
      subject: request.title,
      data: { requestId, status },
    });

    return { requestId, status: result?.status ?? status };
  });
}
