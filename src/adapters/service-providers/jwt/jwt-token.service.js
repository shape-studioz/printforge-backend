/**
 * `TokenServicePort`: JWT access tokens and opaque refresh tokens.
 *
 * Access tokens are short-lived JWTs: stateless, so no database hit on every request.
 * Refresh tokens are **random bytes, stored hashed** — never JWTs. A JWT refresh token
 * cannot be revoked without a blocklist, and "sign out of all devices" has to actually
 * work. The hash means a database leak does not hand out live sessions.
 */
import jwt from 'jsonwebtoken';
import { randomBytes, createHash } from 'node:crypto';
import { TokenServicePort } from '../../../application/services/token.service.js';
import { UnauthorizedError } from '../../../application/errors/index.js';
import { ttlToSeconds, expiryFrom } from '../../../utilities/time.js';
import config from '../../../infrastructure/config/index.js';

export function makeJwtTokenService({ authConfig = config.auth } = {}) {
  function hashToken(token) {
    return createHash('sha256').update(token).digest('hex');
  }

  const service = {
    signAccessToken({ userId, role = 'user', sessionId }) {
      return jwt.sign({ sub: userId, role, sid: sessionId, typ: 'access' }, authConfig.accessSecret, {
        expiresIn: authConfig.accessTtl,
        issuer: authConfig.issuer,
      });
    },

    verifyAccessToken(token) {
      try {
        const payload = jwt.verify(token, authConfig.accessSecret, { issuer: authConfig.issuer });
        if (payload.typ !== 'access') throw new Error('wrong token type');
        return payload;
      } catch (err) {
        if (err?.name === 'TokenExpiredError') {
          throw new UnauthorizedError('Your session has expired. Refresh and retry.', 'TOKEN_EXPIRED');
        }
        throw new UnauthorizedError('That access token is not valid.', 'TOKEN_INVALID');
      }
    },

    /** The token the client stores, and the hash we keep. The plaintext is never persisted. */
    createOpaqueToken(bytes = 48) {
      const token = randomBytes(bytes).toString('base64url');
      return { token, hash: hashToken(token) };
    },

    hashToken,

    accessTokenLifetimeSeconds() {
      return ttlToSeconds(authConfig.accessTtl);
    },

    refreshTokenExpiry(from = new Date()) {
      return expiryFrom(authConfig.refreshTtl, from);
    },
  };

  return TokenServicePort.assertImplements(service);
}
