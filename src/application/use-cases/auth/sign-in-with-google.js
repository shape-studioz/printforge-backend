/**
 * Google sign-in. Three cases, and the middle one is the one people get wrong:
 *
 *  1. a known Google identity → sign in
 *  2. an unknown Google identity whose email already has a password account → **link
 *     them**. Refusing here is how you get support tickets from people locked out of
 *     their own account for using the other button.
 *  3. nobody → create the account, already email-verified, since Google just said so
 */
import { BadRequestError, UnauthorizedError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { UserStatus } from '../../../domain/constants/user.js';
import { makeEmail } from '../../../domain/value-objects/email.js';
import { userMapper } from '../../mappers/index.js';

export function makeSignInWithGoogle({
  userRepository,
  auditRepository,
  googleIdentity,
  issueSession,
  allocateUsername,
  clock,
}) {
  return withDomainErrors(async function signInWithGoogle({ idToken, deviceName, appVersion }, context = {}) {
    if (!googleIdentity.isConfigured()) {
      throw new BadRequestError('Google sign-in is not configured on this server.', 'GOOGLE_NOT_CONFIGURED');
    }

    const identity = await googleIdentity.verifyIdToken(idToken);

    if (!identity.email || !identity.emailVerified) {
      throw new UnauthorizedError('That Google account has no verified email.', 'GOOGLE_EMAIL_UNVERIFIED');
    }

    const email = makeEmail(identity.email).value;
    let user = await userRepository.findByGoogleSubject(identity.subject);
    let isNewUser = false;

    if (!user) {
      const byEmail = await userRepository.findByEmail(email);
      if (byEmail) {
        user = await userRepository.linkGoogleIdentity({
          userId: byEmail.id,
          googleSub: identity.subject,
          photoUrl: identity.picture,
        });
      } else {
        const displayName = identity.name || email.split('@')[0];
        user = await userRepository.create({
          email,
          googleSub: identity.subject,
          displayName,
          username: await allocateUsername({ displayName, email }),
          photoUrl: identity.picture ?? null,
          emailVerifiedAt: clock.now(),
        });
        isNewUser = true;
      }
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenError('This account is suspended.', 'ACCOUNT_SUSPENDED');
    }

    const tokens = await issueSession({ user, deviceName, appVersion }, context);
    await userRepository.touchLastSeen(user.id);
    await auditRepository.record({
      action: AuditAction.GOOGLE_SIGN_IN,
      actorId: user.id,
      entityType: 'user',
      entityId: user.id,
      data: { isNewUser },
      context,
    });

    return { user: userMapper.toApiUser(user), tokens, isNewUser };
  });
}
