/**
 * `MailerServicePort` over a real provider.
 *
 * Deliberately not stubbed with a silent success: a mail transport that is configured
 * but not implemented must fail loudly, because "password reset emails quietly go
 * nowhere in production" is the worst possible version of this bug.
 *
 * Implementing it means filling in `deliver` — SES, Postmark, Resend, plain SMTP — and
 * changing nothing else anywhere in the codebase.
 */
import { MailerServicePort } from '../../../application/services/mailer.service.js';

export function makeSmtpMailerService() {
  const notImplemented = async () => {
    throw new Error('The SMTP mail transport is not implemented yet. Set MAIL_TRANSPORT=console or implement it.');
  };

  return MailerServicePort.assertImplements({
    sendVerificationEmail: notImplemented,
    sendPasswordResetEmail: notImplemented,
    sendPasswordChangedEmail: notImplemented,
  });
}
