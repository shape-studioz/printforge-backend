/**
 * A signed-in device, and the refresh tokens issued to it.
 *
 * The rules here are the ones that decide whether a token still works, and they are
 * pure functions of the row plus the current time — which is why `now` is passed in
 * rather than read from the clock. A test for "expires in one second" should not take a
 * second to run.
 */
import { DomainError } from '../errors.js';

export function makeSession({
  id = null,
  userId,
  userAgent = null,
  ip = null,
  deviceName = null,
  appVersion = null,
  lastUsedAt = null,
  expiresAt,
  revokedAt = null,
  revokedReason = null,
  createdAt = null,
} = {}) {
  if (!userId) throw new DomainError('A session belongs to a user.', 'SESSION_USER_REQUIRED');
  if (!expiresAt) throw new DomainError('A session must expire.', 'SESSION_EXPIRY_REQUIRED');

  return Object.freeze({
    id,
    userId,
    userAgent,
    ip,
    deviceName,
    appVersion,
    lastUsedAt,
    expiresAt,
    revokedAt,
    revokedReason,
    createdAt,

    isRevoked: () => Boolean(revokedAt),
    isExpired: (now = new Date()) => new Date(expiresAt) <= now,
    isLive: (now = new Date()) => !revokedAt && new Date(expiresAt) > now,
  });
}

export function makeRefreshToken({
  id = null,
  sessionId,
  userId,
  expiresAt,
  usedAt = null,
  revokedAt = null,
  revokedReason = null,
  replacedById = null,
  createdAt = null,
} = {}) {
  if (!sessionId) throw new DomainError('A refresh token belongs to a session.', 'TOKEN_SESSION_REQUIRED');

  return Object.freeze({
    id,
    sessionId,
    userId,
    expiresAt,
    usedAt,
    revokedAt,
    revokedReason,
    replacedById,
    createdAt,

    isSpent: () => Boolean(usedAt) || Boolean(revokedAt),
    isExpired: (now = new Date()) => new Date(expiresAt) <= now,

    /**
     * A token that has already been spent coming back is a replay — the token was copied
     * off the device. The caller's job is then to revoke the whole session, not just this
     * row, so neither the thief nor the real device keeps it.
     */
    isReplay: () => Boolean(usedAt) || Boolean(revokedAt),
  });
}

export const RevokeReason = Object.freeze({
  LOGOUT: 'logout',
  LOGOUT_ALL: 'logout_all',
  PASSWORD_CHANGED: 'password_changed',
  PASSWORD_RESET: 'password_reset',
  REUSE_DETECTED: 'reuse_detected',
  ACCOUNT_DELETED: 'account_deleted',
});
