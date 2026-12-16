/**
 * Rotate a refresh token.
 *
 * Consume the presented token and issue its replacement in one transaction, so a crash
 * in between cannot leave two live tokens or none.
 *
 * A token that is already used or revoked coming back is a **replay** — the only way
 * that happens is that a copy was taken off the device — so the whole session dies
 * rather than just that row. The alternative, returning "invalid token", leaves the
 * thief holding a working session and tells them nothing was noticed.
 */
import { UnauthorizedError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction, AuditOutcome } from '../../common/audit/audit-action.js';
import { RevokeReason } from '../../../domain/entities/session.entity.js';
import { UserStatus } from '../../../domain/constants/user.js';
import { isPast } from '../../../utilities/time.js';

export function makeRefreshSession({
  userRepository,
  sessionRepository,
  auditRepository,
  tokenService,
  transaction,
  clock,
  logger,
}) {
  return withDomainErrors(async function refreshSession({ refreshToken }, context = {}) {
    const presented = await sessionRepository.findRefreshTokenByHash(tokenService.hashToken(refreshToken));

    if (!presented) throw new UnauthorizedError('That refresh token is not valid.', 'REFRESH_INVALID');

    if (presented.used_at || presented.revoked_at) {
      const killed = await sessionRepository.revokeSession(presented.session_id, RevokeReason.REUSE_DETECTED);
      await auditRepository.record({
        action: AuditAction.TOKEN_REUSE_DETECTED,
        actorId: presented.user_id,
        entityType: 'session',
        entityId: presented.session_id,
        outcome: AuditOutcome.DENIED,
        data: { alreadyUsed: Boolean(presented.used_at), sessionsRevoked: killed },
        context,
      });
      logger.warn({ userId: presented.user_id, sessionId: presented.session_id }, 'refresh token reuse detected');
      throw new UnauthorizedError('That session was ended for security. Sign in again.', 'REFRESH_REUSED');
    }

    if (presented.session_revoked_at) {
      throw new UnauthorizedError('That session was signed out.', 'SESSION_REVOKED');
    }
    if (isPast(presented.expires_at, clock.now())) {
      throw new UnauthorizedError('That session has expired. Sign in again.', 'REFRESH_EXPIRED');
    }
    if (presented.user_status !== UserStatus.ACTIVE) {
      throw new ForbiddenError('This account is not active.', 'ACCOUNT_INACTIVE');
    }

    const expiresAt = tokenService.refreshTokenExpiry(clock.now());

    const issued = await transaction.run(async () => {
      const next = tokenService.createOpaqueToken();
      const created = await sessionRepository.createRefreshToken({
        sessionId: presented.session_id,
        userId: presented.user_id,
        tokenHash: next.hash,
        expiresAt,
      });

      // The guarded UPDATE is the lock: two requests racing with the same token mean
      // only one matches, and the loser is correctly treated as a replay next time.
      const consumed = await sessionRepository.consumeRefreshToken({
        tokenId: presented.id,
        replacedById: created.id,
      });
      if (!consumed) throw new UnauthorizedError('That refresh token is no longer valid.', 'REFRESH_INVALID');

      const session = await sessionRepository.touchSession({
        sessionId: presented.session_id,
        ip: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        expiresAt,
      });
      if (!session) throw new UnauthorizedError('That session was signed out.', 'SESSION_REVOKED');

      return { token: next.token, expiresAt: session.expires_at };
    });

    const user = await userRepository.findById(presented.user_id);
    await auditRepository.record({
      action: AuditAction.TOKEN_REFRESHED,
      actorId: user.id,
      entityType: 'session',
      entityId: presented.session_id,
      context,
    });

    return {
      tokens: {
        accessToken: tokenService.signAccessToken({
          userId: user.id,
          role: user.role,
          sessionId: presented.session_id,
        }),
        refreshToken: issued.token,
        tokenType: 'Bearer',
        expiresInSeconds: tokenService.accessTokenLifetimeSeconds(),
        refreshExpiresAt: issued.expiresAt,
      },
    };
  });
}
