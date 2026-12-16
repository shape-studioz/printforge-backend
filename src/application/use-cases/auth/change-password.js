/**
 * Change a password from inside the app.
 *
 * Every other device is signed out, but not this one — a password change is how you
 * kick out whoever else is signed in, and making the person re-authenticate on the
 * device they just used would be a strange reward for doing the safe thing.
 */
import { BadRequestError, NotFoundError, UnauthorizedError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction, AuditOutcome } from '../../common/audit/audit-action.js';
import { RevokeReason } from '../../../domain/entities/session.entity.js';

export function makeChangePassword({
  userRepository,
  sessionRepository,
  auditRepository,
  passwordService,
  transaction,
  mailer,
}) {
  return withDomainErrors(async function changePassword(
    { userId, sessionId, currentPassword, newPassword },
    context = {},
  ) {
    const user = await userRepository.findById(userId);
    if (!user) throw new NotFoundError('Account');

    const storedHash = await userRepository.getPasswordHash(userId);
    if (!storedHash) {
      throw new BadRequestError(
        'This account signs in with Google. Set a password from the reset flow first.',
        'NO_PASSWORD_SET',
      );
    }

    const matches = await passwordService.verify(storedHash, currentPassword);
    if (!matches) {
      await auditRepository.record({
        action: AuditAction.PASSWORD_CHANGED,
        actorId: userId,
        outcome: AuditOutcome.FAILURE,
        context,
      });
      throw new UnauthorizedError('Your current password is not correct.', 'INVALID_CREDENTIALS');
    }

    await transaction.run(async () => {
      await userRepository.setPasswordHash(userId, await passwordService.hash(newPassword));
      await sessionRepository.revokeAllForUser(userId, RevokeReason.PASSWORD_CHANGED, sessionId);
    });

    await auditRepository.record({
      action: AuditAction.PASSWORD_CHANGED,
      actorId: userId,
      entityType: 'user',
      entityId: userId,
      context,
    });
    await mailer.sendPasswordChangedEmail({ to: user.email, displayName: user.display_name }).catch(() => {});
  });
}
