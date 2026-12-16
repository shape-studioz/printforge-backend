/**
 * Hashing and checking passwords.
 *
 * `verify` must take the same time whether or not the account exists, so the adapter
 * burns a decoy hash for an unknown user. That is a security property of the port, not
 * an implementation detail: a replacement adapter has to honour it.
 */
import { definePort } from '../repositories/define-port.js';

export const PasswordServicePort = definePort('PasswordService', ['hash', 'verify', 'needsRehash']);
