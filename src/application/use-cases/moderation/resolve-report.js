/**
 * Close a report, and do the thing it is being closed with.
 *
 * The outcome and the action are one call in one transaction. Split in two — "remove
 * the post" then "close the report" — and the queue fills with reports whose content is
 * already gone, which a moderator then has to re-decide.
 *
 * Suspension is deliberately not available here: a report is about a piece of content,
 * and suspending an account is a decision about a person. It has its own endpoint, its
 * own reason field and its own audit line.
 */
import { ConflictError, NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import {
  assertResolvable,
  assertRemovable,
  statusFor,
} from '../../../domain/entities/report.entity.js';
import { Resolution } from '../../../domain/constants/moderation.js';
import { NotificationType } from '../../../domain/constants/notification.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { moderationMapper } from '../../mappers/index.js';

export function makeResolveReport({
  reportRepository,
  auditRepository,
  transaction,
  notify = null,
  logger = null,
}) {
  return withDomainErrors(async function resolveReport(
    { reportId, moderator, resolution, note = '' },
    context = {},
  ) {
    const row = await reportRepository.findById(reportId);
    if (!row) throw new NotFoundError('Report');
    assertResolvable(row);

    if (resolution === Resolution.CONTENT_REMOVED) assertRemovable(row.target_type);

    const status = statusFor(resolution);

    await transaction.run(async () => {
      const closed = await reportRepository.resolve({
        reportId,
        status,
        resolution,
        note,
        handledBy: moderator.id,
      });
      if (!closed) {
        throw new ConflictError('Someone else just closed that report.', 'REPORT_CLOSED');
      }

      if (resolution === Resolution.CONTENT_REMOVED) {
        await reportRepository.removeContent({
          targetType: row.target_type,
          targetId: row.target_id,
          moderatorId: moderator.id,
          reason: note || row.reason,
        });
      }
    });

    await auditRepository.record({
      action: AuditAction.REPORT_RESOLVED,
      actorId: moderator.id,
      entityType: 'report',
      entityId: reportId,
      data: {
        resolution,
        targetType: row.target_type,
        targetId: row.target_id,
        targetOwnerId: row.target_owner_id,
      },
      context,
    });

    // The author is told their content went, and why. A takedown nobody is told about
    // is indistinguishable from a bug, and teaches nobody anything.
    if (resolution === Resolution.CONTENT_REMOVED && notify && row.target_owner_id) {
      await notify({
        userId: row.target_owner_id,
        type: NotificationType.MODERATION,
        entityType: row.target_type,
        entityId: row.target_id,
        data: { reason: row.reason, note },
      }).catch((err) => logger?.warn({ err }, 'moderation notice not delivered'));
    }

    return moderationMapper.toModeratorReport(await reportRepository.findById(reportId));
  });
}
