/** Sign out every device. The count comes back so the app can say how many. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { RevokeReason } from '../../../domain/entities/session.entity.js';

export function makeLogoutAll({ sessionRepository, auditRepository }) {
  return withDomainErrors(async function logoutAll({ userId, exceptSessionId = null }, context = {}) {
    const count = await sessionRepository.revokeAllForUser(userId, RevokeReason.LOGOUT_ALL, exceptSessionId);
    await auditRepository.record({
      action: AuditAction.LOGGED_OUT_ALL,
      actorId: userId,
      data: { sessionsRevoked: count },
      context,
    });
    return { sessionsRevoked: count };
  });
}
