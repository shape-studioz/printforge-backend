/**
 * Start a password reset.
 *
 * Always resolves, whether or not the address is registered — the caller answers 204
 * either way. A different response for a known address is a user-enumeration oracle,
 * and "which of these ten thousand emails has an account" is exactly what it would be
 * used for.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction, AuditOutcome } from '../../common/audit/audit-action.js';
import { AuthTokenType } from '../../../domain/entities/auth-token.entity.js';
import { expiryFrom } from '../../../utilities/time.js';

const PASSWORD_RESET_TTL = '1h';

export function makeRequestPasswordReset({
  userRepository,
  sessionRepository,
  auditRepository,
  tokenService,
  mailer,
  clock,
  logger,
}) {
  return withDomainErrors(async function requestPasswordReset({ email }, context = {}) {
    const user = await userRepository.findByEmail(email);

    await auditRepository.record({
      action: AuditAction.PASSWORD_RESET_REQUESTED,
      actorId: user?.id ?? null,
      outcome: user ? AuditOutcome.SUCCESS : AuditOutcome.FAILURE,
      data: { emailTried: email, known: Boolean(user) },
      context,
    });

    if (!user) return;

    const { token, hash } = tokenService.createOpaqueToken(32);
    await sessionRepository.consumeOutstandingAuthTokens(user.id, AuthTokenType.PASSWORD_RESET);
    await sessionRepository.createAuthToken({
      userId: user.id,
      type: AuthTokenType.PASSWORD_RESET,
      tokenHash: hash,
      expiresAt: expiryFrom(PASSWORD_RESET_TTL, clock.now()),
      ip: context.ip ?? null,
    });

    await mailer
      .sendPasswordResetEmail({ to: user.email, displayName: user.display_name, token })
      .catch((err) => logger.error({ err, userId: user.id }, 'could not send the password reset email'));
  });
}

export { PASSWORD_RESET_TTL };
