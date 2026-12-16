/**
 * Sign in with an email and a password.
 *
 * **No account enumeration.** A wrong email and a wrong password give the identical
 * error, and the password check runs even when there is no such account — the password
 * service burns a decoy hash — so the response time does not answer the question
 * either. Undoing either half quietly turns this endpoint into a list of who has an
 * account here.
 */
import { UnauthorizedError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction, AuditOutcome } from '../../common/audit/audit-action.js';
import { UserStatus } from '../../../domain/constants/user.js';
import { userMapper } from '../../mappers/index.js';

/** One error for every credential failure, so the response cannot be used to probe. */
function invalidCredentials() {
  return new UnauthorizedError('That email and password do not match.', 'INVALID_CREDENTIALS');
}

export function makeLoginUser({ userRepository, auditRepository, passwordService, issueSession, logger }) {
  return withDomainErrors(async function loginUser({ email, password, deviceName, appVersion }, context = {}) {
    const user = await userRepository.findByEmail(email);
    const storedHash = user ? await userRepository.getPasswordHash(user.id) : null;

    // Runs even when there is no user: `verify` burns the same time against a decoy.
    const matches = await passwordService.verify(storedHash, password);

    if (!user || !matches) {
      await auditRepository.record({
        action: AuditAction.LOGIN_FAILED,
        actorId: user?.id ?? null,
        outcome: AuditOutcome.FAILURE,
        data: { emailTried: email, reason: user ? 'bad_password' : 'no_account' },
        context,
      });
      throw invalidCredentials();
    }

    if (user.status === UserStatus.SUSPENDED) {
      await auditRepository.record({
        action: AuditAction.LOGIN_FAILED,
        actorId: user.id,
        outcome: AuditOutcome.DENIED,
        data: { reason: 'suspended' },
        context,
      });
      throw new ForbiddenError('This account is suspended. Contact support.', 'ACCOUNT_SUSPENDED');
    }

    // An old hash gets quietly upgraded on a successful sign-in — the only moment the
    // plaintext is available to rehash with.
    if (passwordService.needsRehash(storedHash)) {
      await userRepository
        .setPasswordHash(user.id, await passwordService.hash(password))
        .catch((err) => logger.warn({ err, userId: user.id }, 'password rehash failed'));
    }

    const tokens = await issueSession({ user, deviceName, appVersion }, context);
    await userRepository.touchLastSeen(user.id);
    await auditRepository.record({
      action: AuditAction.LOGIN_SUCCEEDED,
      actorId: user.id,
      entityType: 'user',
      entityId: user.id,
      context,
    });

    return { user: userMapper.toApiUser(user), tokens };
  });
}
