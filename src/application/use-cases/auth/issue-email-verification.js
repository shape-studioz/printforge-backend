/**
 * Mints a single-use verification code and mails it.
 *
 * Issuing a new one retires the outstanding ones, so the code in the latest email is
 * always the one that works — otherwise someone who asks twice gets two live codes and
 * uses the older message.
 */
import { AuthTokenType } from '../../../domain/entities/auth-token.entity.js';
import { expiryFrom } from '../../../utilities/time.js';

const EMAIL_VERIFY_TTL = '24h';

export function makeIssueEmailVerification({ sessionRepository, tokenService, mailer, clock }) {
  return async function issueEmailVerification({ user }, context = {}) {
    const { token, hash } = tokenService.createOpaqueToken(32);

    await sessionRepository.consumeOutstandingAuthTokens(user.id, AuthTokenType.EMAIL_VERIFY);
    await sessionRepository.createAuthToken({
      userId: user.id,
      type: AuthTokenType.EMAIL_VERIFY,
      tokenHash: hash,
      expiresAt: expiryFrom(EMAIL_VERIFY_TTL, clock.now()),
      ip: context.ip ?? null,
    });

    await mailer.sendVerificationEmail({ to: user.email, displayName: user.display_name, token });
  };
}

export { EMAIL_VERIFY_TTL };
