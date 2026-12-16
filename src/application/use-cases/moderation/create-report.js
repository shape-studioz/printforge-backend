/**
 * Flag something.
 *
 * The owner of the target is looked up here rather than taken from the client, because
 * it decides two things the client must not: whether this is a self-report, and whose
 * account a suspension would land on.
 *
 * Nobody is notified that they were reported, which is why this takes no `notify`: the
 * reported person learns of it only if a moderator acts, and the reporter is not told
 * who else flagged the same thing.
 *
 * Reporting twice is quietly idempotent. The person tapping the button again is not
 * attacking the system; they are worried nothing happened. They get their existing
 * report back rather than an error.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { NotFoundError } from '../../errors/index.js';
import { makeReport } from '../../../domain/entities/report.entity.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { moderationMapper } from '../../mappers/index.js';

export function makeCreateReport({ reportRepository, auditRepository, logger = null }) {
  return withDomainErrors(async function createReport(
    { user, targetType, targetId, reason, details = '' },
    context = {},
  ) {
    const targetOwnerId = await reportRepository.findTargetOwner({ targetType, targetId });
    if (!targetOwnerId) throw new NotFoundError('That content');

    const report = makeReport({
      reporterId: user.id,
      targetType,
      targetId,
      targetOwnerId,
      reason,
      details,
    });

    const existing = await reportRepository.findOpenByReporter({
      reporterId: user.id,
      targetType,
      targetId,
    });
    if (existing) {
      return moderationMapper.toApiReport(await reportRepository.findById(existing.id));
    }

    const { id } = await reportRepository.create(report);

    await auditRepository.record({
      action: AuditAction.REPORT_CREATED,
      actorId: user.id,
      entityType: 'report',
      entityId: id,
      data: { targetType, targetId, reason },
      context,
    });

    if (report.isUrgent()) {
      // Not a notification — a log line a human watches. Urgent reports should not wait
      // for someone to open the queue.
      logger?.warn({ reportId: id, reason, targetType, targetId }, 'urgent report filed');
    }

    return moderationMapper.toApiReport(await reportRepository.findById(id));
  });
}
