/**
 * Outbound mail.
 *
 * `console` transport is the default and prints the message instead of sending it, so
 * local development has working password resets without an SMTP account. Swapping in a
 * real provider (SES, Postmark, Resend) means implementing `send` here and nothing else:
 * the services below only ever call `sendPasswordResetEmail` and friends.
 */
import config from '../../config/index.js';
import { createLogger } from '../logger/index.js';

const log = createLogger('mail');

async function send({ to, subject, text }) {
  if (config.mail.transport === 'console') {
    // Not `logger.info`: in development this is meant to be read by a human, and the
    // link must not be swallowed by a log level. It never runs in production.
    log.info({ to, subject }, 'outbound mail (console transport)');
    process.stdout.write(`\n──── mail to ${to} ────\n${subject}\n\n${text}\n────────────────────────\n\n`);
    return { delivered: true, transport: 'console' };
  }

  // SMTP/provider transport goes here. Deliberately not stubbed with a silent success:
  // a mail provider that is configured but not implemented should fail loudly.
  throw new Error(`Mail transport "${config.mail.transport}" is not implemented yet.`);
}

export async function sendVerificationEmail({ to, displayName, token }) {
  return send({
    to,
    subject: 'Verify your Printforge email',
    text:
      `Hi ${displayName},\n\n` +
      'Confirm this address to finish setting up your Printforge account.\n\n' +
      `Verification code: ${token}\n\n` +
      'The code is valid for 24 hours. If you did not create an account, ignore this email.\n',
  });
}

export async function sendPasswordResetEmail({ to, displayName, token }) {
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
}

export async function sendPasswordChangedEmail({ to, displayName }) {
  return send({
    to,
    subject: 'Your Printforge password was changed',
    text:
      `Hi ${displayName},\n\n` +
      'Your password was just changed and every signed-in device was signed out.\n\n' +
      'If this was not you, reset your password immediately.\n',
  });
}
