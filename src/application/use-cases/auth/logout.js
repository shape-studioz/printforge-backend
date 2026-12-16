/**
 * End one session.
 *
 * Takes a refresh token or the current session id — the app has one or the other
 * depending on whether the access token is still valid, and neither path should force a
 * sign-in just to sign out.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { RevokeReason } from '../../../domain/entities/session.entity.js';

export function makeLogout({ sessionRepository, auditRepository, tokenService }) {
  return withDomainErrors(async function logout({ refreshToken, sessionId }, context = {}) {
    if (refreshToken) {
      const token = await sessionRepository.findRefreshTokenByHash(tokenService.hashToken(refreshToken));
      if (token) await sessionRepository.revokeSession(token.session_id, RevokeReason.LOGOUT);
      await auditRepository.record({
        action: AuditAction.LOGGED_OUT,
        actorId: token?.user_id ?? null,
        context,
      });
      return;
    }

    if (sessionId) {
      await sessionRepository.revokeSession(sessionId, RevokeReason.LOGOUT);
      await auditRepository.record({
        action: AuditAction.LOGGED_OUT,
        actorId: context.userId ?? null,
        entityType: 'session',
        entityId: sessionId,
        context,
      });
    }
  });
}
