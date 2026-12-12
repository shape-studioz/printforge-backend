/**
 * JWT access tokens and opaque refresh tokens.
 *
 * Access tokens are short-lived JWTs: stateless, so no database hit on every request.
 * Refresh tokens are **random bytes, stored hashed** — never JWTs. A JWT refresh token
 * cannot be revoked without a blocklist, and "sign out of all devices" has to actually
 * work. The hash means a database leak does not hand out live sessions.
 */
import jwt from 'jsonwebtoken';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import config from '../../config/index.js';
import { UnauthorizedError } from '../errors/index.js';

export function signAccessToken({ userId, role = 'user', sessionId }) {
  return jwt.sign({ sub: userId, role, sid: sessionId, typ: 'access' }, config.auth.accessSecret, {
    expiresIn: config.auth.accessTtl,
    issuer: config.auth.issuer,
  });
}

export function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, config.auth.accessSecret, { issuer: config.auth.issuer });
    if (payload.typ !== 'access') throw new Error('wrong token type');
    return payload;
  } catch (err) {
    if (err?.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Your session has expired. Refresh and retry.', 'TOKEN_EXPIRED');
    }
    throw new UnauthorizedError('That access token is not valid.', 'TOKEN_INVALID');
  }
}

/** A refresh token the client stores, and the hash we keep. The plaintext is never persisted. */
export function createRefreshToken() {
  const token = randomBytes(48).toString('base64url');
  return { token, hash: hashToken(token) };
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

/** Constant-time compare, so a token cannot be guessed a byte at a time. */
export function tokensMatch(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** Single-use tokens for email verification and password reset. */
export function createSingleUseToken(bytes = 32) {
  const token = randomBytes(bytes).toString('base64url');
  return { token, hash: hashToken(token) };
}

/** "30d" / "15m" / "900" → milliseconds. */
export function ttlToMs(ttl) {
  if (typeof ttl === 'number') return ttl * 1000;
  const match = /^(\d+)\s*([smhdw])?$/.exec(String(ttl).trim());
  if (!match) throw new Error(`Unrecognised TTL "${ttl}"`);
  const value = Number(match[1]);
  const unit = match[2] ?? 's';
  const factor = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }[unit];
  return value * factor;
}

export function expiryFrom(ttl, from = new Date()) {
  return new Date(from.getTime() + ttlToMs(ttl));
}
