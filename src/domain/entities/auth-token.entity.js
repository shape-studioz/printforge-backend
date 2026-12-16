/**
 * A single-use token: email verification or password reset.
 *
 * `consumedAt` is what makes it single-use, which is what stops a reset link in a
 * forwarded email from working twice.
 */
import { DomainError } from '../errors.js';

export const AuthTokenType = Object.freeze({
  EMAIL_VERIFY: 'email_verify',
  PASSWORD_RESET: 'password_reset',
});

export const AUTH_TOKEN_TYPES = Object.values(AuthTokenType);

export function makeAuthToken({ id = null, userId, type, expiresAt, consumedAt = null, createdAt = null } = {}) {
  if (!AUTH_TOKEN_TYPES.includes(type)) throw new DomainError(`Unknown token type "${type}".`, 'TOKEN_TYPE_INVALID');
  if (!userId) throw new DomainError('A token belongs to a user.', 'TOKEN_USER_REQUIRED');

  return Object.freeze({
    id,
    userId,
    type,
    expiresAt,
    consumedAt,
    createdAt,

    isConsumed: () => Boolean(consumedAt),
    isExpired: (now = new Date()) => new Date(expiresAt) <= now,
    isUsable: (now = new Date()) => !consumedAt && new Date(expiresAt) > now,
  });
}
