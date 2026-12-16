/**
 * A handle: 3–30 characters of letters, digits, dot or underscore.
 *
 * `deriveUsername` turns a display name into a candidate. It lives here rather than in
 * the signup use case because the rule — what characters survive, what the fallback is
 * when nothing does — is part of what a username *is*.
 */
import { DomainError } from '../errors.js';

const SHAPE = /^[a-z0-9_.]{3,30}$/;

export function makeUsername(raw) {
  if (typeof raw !== 'string') throw new DomainError('A username is required.', 'USERNAME_REQUIRED');

  const value = raw.trim().toLowerCase();

  if (!SHAPE.test(value)) {
    throw new DomainError(
      'Usernames are 3–30 characters: letters, numbers, dot or underscore.',
      'USERNAME_INVALID',
    );
  }

  return Object.freeze({ value, toString: () => value });
}

export function isValidUsername(raw) {
  try {
    makeUsername(raw);
    return true;
  } catch {
    return false;
  }
}

/**
 * "Alex Patel" → "alexpatel". A name of only punctuation falls back to the local part of
 * the email, and a result shorter than three characters is padded rather than rejected —
 * nobody should fail signup because their name is "Jo".
 */
export function deriveUsernameSeed(displayName, email) {
  const fromName = String(displayName ?? '').toLowerCase().replace(/[^a-z0-9_.]+/g, '').slice(0, 24);
  if (fromName.length >= 3) return fromName;

  const local = String(email ?? '').split('@')[0] ?? '';
  const fromEmail = local.toLowerCase().replace(/[^a-z0-9_.]+/g, '').slice(0, 24);
  if (fromEmail.length >= 3) return fromEmail;

  return `maker${fromName}${fromEmail}`.slice(0, 24);
}

/** Collisions get four digits, which is what the unique constraint then confirms. */
export function suffixUsername(seed, attempt) {
  if (attempt === 0) return seed.slice(0, 30);
  const suffix = String(1000 + ((attempt * 7919) % 9000));
  return `${seed.slice(0, 30 - suffix.length)}${suffix}`;
}
