/**
 * `MailerServicePort` that prints instead of sending.
 *
 * The default, so local development has working password resets without an SMTP
 * account. Each method is one message: the wording of every email the product sends
 * lives here, and a use case cannot invent a subject line.
 */
import { MailerServicePort } from '../../../application/services/mailer.service.js';
import { createLogger } from '../../../infrastructure/logger/index.js';

const log = createLogger('mail');

export function makeConsoleMailerService({ from = 'no-reply@printforge.app', write = (s) => process.stdout.write(s) } = {}) {
  async function send({ to, subject, text }) {
    // Not only `log.info`: in development this is meant to be read by a human, and the
    // code must not be swallowed by a log level. It never runs in production.
    log.info({ to, from, subject }, 'outbound mail (console transport)');
    write(`\n──── mail to ${to} ────\n${subject}\n\n${text}\n────────────────────────\n\n`);
    return { delivered: true, transport: 'console' };
  }

  const service = {
    async sendVerificationEmail({ to, displayName, token }) {
      return send({
        to,
        subject: 'Verify your Printforge email',
        text:
          `Hi ${displayName},\n\n` +
          'Confirm this address to finish setting up your Printforge account.\n\n' +
          `Verification code: ${token}\n\n` +
          'The code is valid for 24 hours. If you did not create an account, ignore this email.\n',
      });
    },

    async sendPasswordResetEmail({ to, displayName, token }) {
      return send({
        to,
        subject: 'Reset your Printforge password',
        text:
          `Hi ${displayName},\n\n` +
          'Use this code to set a new password.\n\n' +
          `Reset code: ${token}\n\n` +
          'The code is valid for 1 hour and can be used once. If you did not ask for this, ' +
          'ignore this email — your password has not changed.\n',
      });
    },

    async sendPasswordChangedEmail({ to, displayName }) {
      return send({
        to,
        subject: 'Your Printforge password was changed',
        text:
          `Hi ${displayName},\n\n` +
          'Your password was just changed and every signed-in device was signed out.\n\n' +
          'If this was not you, reset your password immediately.\n',
      });
    },
  };

  return MailerServicePort.assertImplements(service);
}
