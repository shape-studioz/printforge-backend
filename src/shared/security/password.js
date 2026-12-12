/**
 * Argon2id for password hashing — the current OWASP recommendation, and unlike bcrypt it
 * is not quietly truncated at 72 bytes.
 *
 * Verification is deliberately constant-ish: `verify` on a non-existent user still runs a
 * hash so a timing difference cannot be used to enumerate accounts.
 */
import argon2 from 'argon2';

const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456, // 19 MiB — OWASP minimum for argon2id
  timeCost: 2,
  parallelism: 1,
};

/** A valid hash of a value nobody knows, used to burn the same time on unknown users. */
let decoyHash = null;

export async function hashPassword(plain) {
  return argon2.hash(plain, OPTIONS);
}

export async function verifyPassword(hash, plain) {
  if (!hash) {
    decoyHash ??= await argon2.hash('printforge-decoy-value', OPTIONS);
    await argon2.verify(decoyHash, plain).catch(() => false);
    return false;
  }
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

/** True when the stored hash was made with weaker parameters and should be upgraded on login. */
export function needsRehash(hash) {
  try {
    return argon2.needsRehash(hash, OPTIONS);
  } catch {
    return true;
  }
}
