/**
 * Outbound mail.
 *
 * Each method is one *message*, not a generic `send`, so a use case cannot invent a
 * subject line and the wording of every email lives in one adapter.
 */
import { definePort } from '../repositories/define-port.js';

export const MailerServicePort = definePort('MailerService', [
  'sendVerificationEmail',
  'sendPasswordResetEmail',
  'sendPasswordChangedEmail',
]);
