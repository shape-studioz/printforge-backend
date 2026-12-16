/**
 * `PasswordServicePort`, using argon2id — the current OWASP recommendation, and unlike
 * bcrypt it is not quietly truncated at 72 bytes.
 *
 * `verify` against a missing hash still runs a hash, so the response time cannot be
 * used to tell a registered address from an unregistered one. That is a property of the
 * port, not an implementation detail: a replacement adapter has to honour it.
 */
import argon2 from 'argon2';
import { PasswordServicePort } from '../../../application/services/password.service.js';

const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456, // 19 MiB — OWASP minimum for argon2id
  timeCost: 2,
  parallelism: 1,
};

export function makeArgon2PasswordService({ options = OPTIONS } = {}) {
  /** A valid hash of a value nobody knows, used to burn the same time on unknown users. */
  let decoyHash = null;

  const service = {
    async hash(plain) {
      return argon2.hash(plain, options);
    },

    async verify(hash, plain) {
      if (!hash) {
        decoyHash ??= await argon2.hash('printforge-decoy-value', options);
        await argon2.verify(decoyHash, plain).catch(() => false);
        return false;
      }
      try {
        return await argon2.verify(hash, plain);
      } catch {
        return false;
      }
    },

    /** True when the stored hash used weaker parameters and should be upgraded on login. */
    needsRehash(hash) {
      try {
        return argon2.needsRehash(hash, options);
      } catch {
        return true;
      }
    },
  };

  return PasswordServicePort.assertImplements(service);
}
