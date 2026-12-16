/**
 * An email address, normalised once.
 *
 * Normalising in a value object rather than in each validator is what stops
 * `Alex@Example.com ` and `alex@example.com` becoming two accounts. The database column
 * is CITEXT as a second line of defence, but by the time a value reaches it the
 * comparison has already been made correct here.
 */
import { DomainError } from '../errors.js';

// Deliberately permissive. The authoritative test of an address is whether mail to it
// arrives; a stricter pattern only rejects real addresses that look unusual.
const SHAPE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

const MAX_LENGTH = 254; // RFC 5321

export function makeEmail(raw) {
  if (typeof raw !== 'string') throw new DomainError('An email address is required.', 'EMAIL_REQUIRED');

  const value = raw.trim().toLowerCase();

  if (value.length === 0) throw new DomainError('An email address is required.', 'EMAIL_REQUIRED');
  if (value.length > MAX_LENGTH) throw new DomainError('That email address is too long.', 'EMAIL_TOO_LONG');
  if (!SHAPE.test(value)) throw new DomainError('That does not look like an email address.', 'EMAIL_INVALID');

  return Object.freeze({
    value,
    domain: value.slice(value.indexOf('@') + 1),
    toString: () => value,
    equals: (other) => String(other).trim().toLowerCase() === value,
  });
}

export function isValidEmail(raw) {
  try {
    makeEmail(raw);
    return true;
  } catch {
    return false;
  }
}
