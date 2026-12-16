/**
 * Soft-delete an account.
 *
 * The row stays so threads keep their author, but every identifying column is released
 * and every device loses access **in the same transaction** — a delete that signs you
 * out a moment later is a delete that can be interrupted.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { RevokeReason } from '../../../domain/entities/session.entity.js';

export function makeDeleteAccount({ userRepository, sessionRepository, auditRepository, transaction }) {
  return withDomainErrors(async function deleteAccount({ userId }, context = {}) {
    await transaction.run(async () => {
      const deleted = await userRepository.softDelete(userId);
      if (!deleted) throw new NotFoundError('Account');
      await sessionRepository.revokeAllForUser(userId, RevokeReason.ACCOUNT_DELETED);
    });

    await auditRepository.record({
      action: AuditAction.ACCOUNT_DELETED,
      actorId: userId,
      entityType: 'user',
      entityId: userId,
      context,
    });
  });
}
