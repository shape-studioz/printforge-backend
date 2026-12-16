/**
 * Create an account and sign the person straight in.
 *
 * Two deliberate choices:
 *
 *  - The account and its first session are created in one transaction. A signup that
 *    half-succeeds leaves someone with an account they cannot reach.
 *  - A failure to send the verification email does **not** fail the signup. The account
 *    exists and the person can ask for another mail; refusing the registration because
 *    a mail provider blinked would be worse.
 */
import { ConflictError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction, AuditOutcome } from '../../common/audit/audit-action.js';
import { userMapper } from '../../mappers/index.js';

export function makeRegisterUser({
  userRepository,
  auditRepository,
  passwordService,
  transaction,
  issueSession,
  allocateUsername,
  issueEmailVerification,
  logger,
}) {
  return withDomainErrors(async function registerUser(input, context = {}) {
    const { email, password, displayName, username, mobile, deviceName, appVersion } = input;

    const existing = await userRepository.findByEmail(email);
    if (existing) {
      // The one place enumeration is unavoidable — you cannot let two accounts share an
      // address, and silently signing them in would be worse. Audited so a scripted
      // probe is visible.
      await auditRepository.record({
        action: AuditAction.REGISTERED,
        outcome: AuditOutcome.FAILURE,
        data: { reason: 'email_taken' },
        context,
      });
      throw new ConflictError('An account already uses that email. Sign in instead.', 'EMAIL_TAKEN');
    }

    if (username && (await userRepository.isUsernameTaken(username))) {
      throw new ConflictError('That username is taken.', 'USERNAME_TAKEN');
    }

    const passwordHash = await passwordService.hash(password);

    const { user, tokens } = await transaction.run(async () => {
      const created = await userRepository.create({
        email,
        passwordHash,
        displayName,
        username: username ?? (await allocateUsername({ displayName, email })),
        mobile,
      });
      const issued = await issueSession({ user: created, deviceName, appVersion }, context);
      return { user: created, tokens: issued };
    });

    await issueEmailVerification({ user }, context).catch((err) => {
      logger.error({ err, userId: user.id }, 'could not send the verification email');
    });

    await auditRepository.record({
      action: AuditAction.REGISTERED,
      actorId: user.id,
      entityType: 'user',
      entityId: user.id,
      context,
    });

    return { user: userMapper.toApiUser(user), tokens };
  });
}
