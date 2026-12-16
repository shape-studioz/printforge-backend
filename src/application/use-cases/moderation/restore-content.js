/**
 * Undo a takedown.
 *
 * Only content a moderator removed can be restored — the repository's `WHERE
 * removed_by IS NOT NULL` makes an author's own delete untouchable from here. Bringing
 * back something a person chose to delete is a different and much worse mistake than
 * leaving a bad takedown in place for an hour.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertRemovable } from '../../../domain/entities/report.entity.js';
import { AuditAction } from '../../common/audit/audit-action.js';

export function makeRestoreContent({ reportRepository, auditRepository }) {
  return withDomainErrors(async function restoreContent(
    { moderator, targetType, targetId },
    context = {},
  ) {
    assertRemovable(targetType);

    const restored = await reportRepository.restoreContent({ targetType, targetId });
    if (!restored) throw new NotFoundError('Removed content');

    await auditRepository.record({
      action: AuditAction.CONTENT_RESTORED,
      actorId: moderator.id,
      entityType: targetType,
      entityId: targetId,
      context,
    });

    return { targetType, targetId, restored: true };
  });
}
