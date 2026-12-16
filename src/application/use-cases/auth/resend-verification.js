/** Send the verification mail again. A verified address is a silent no-op, not an error. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeResendVerification({ userRepository, issueEmailVerification }) {
  return withDomainErrors(async function resendVerification({ userId }, context = {}) {
    const user = await userRepository.findById(userId);
    if (!user) throw new NotFoundError('Account');
    if (user.email_verified_at) return;
    await issueEmailVerification({ user }, context);
  });
}
