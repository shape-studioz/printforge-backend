/**
 * Finish a password reset.
 *
 * A reset is the recovery path from a compromise, so **every** existing session dies —
 * including the attacker's. Leaving them alive would make the reset cosmetic.
 */
import { BadRequestError, NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { AuthTokenType } from '../../../domain/entities/auth-token.entity.js';
import { RevokeReason } from '../../../domain/entities/session.entity.js';
import { isPast } from '../../../utilities/time.js';

export function makeResetPassword({
  userRepository,
  sessionRepository,
  auditRepository,
  passwordService,
  tokenService,
  transaction,
  mailer,
  clock,
}) {
  return withDomainErrors(async function resetPassword({ token, password }, context = {}) {
    const record = await sessionRepository.findAuthToken({
      type: AuthTokenType.PASSWORD_RESET,
      tokenHash: tokenService.hashToken(token),
    });

    if (!record) throw new BadRequestError('That reset link is not valid.', 'RESET_TOKEN_INVALID');
    if (record.consumed_at) throw new BadRequestError('That reset link was already used.', 'RESET_TOKEN_USED');
    if (isPast(record.expires_at, clock.now())) {
      throw new BadRequestError('That reset link has expired. Ask for a new one.', 'RESET_TOKEN_EXPIRED');
    }

    const user = await userRepository.findById(record.user_id);
    if (!user) throw new NotFoundError('Account');

    await transaction.run(async () => {
      // The consume is the lock: if two requests race, only one UPDATE matches.
      const consumed = await sessionRepository.consumeAuthToken(record.id);
      if (!consumed) throw new BadRequestError('That reset link was already used.', 'RESET_TOKEN_USED');

      await userRepository.setPasswordHash(user.id, await passwordService.hash(password));
      await sessionRepository.revokeAllForUser(user.id, RevokeReason.PASSWORD_RESET);
    });

    await auditRepository.record({
      action: AuditAction.PASSWORD_RESET_COMPLETED,
      actorId: user.id,
      entityType: 'user',
      entityId: user.id,
      context,
    });
    await mailer.sendPasswordChangedEmail({ to: user.email, displayName: user.display_name }).catch(() => {});
  });
}
