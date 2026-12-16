/**
 * Sessions and the refresh tokens issued to them.
 *
 * `createRefreshToken` and `consumeRefreshToken` are separate on purpose: rotation
 * inserts a new row and marks the old one used, and the old row is what makes a stolen
 * copy recognisable when it comes back. A port with a single `rotate` would hide that.
 */
import { definePort } from './define-port.js';

export const SessionRepositoryPort = definePort('SessionRepository', [
  'createSession',
  'findSessionById',
  'listLiveSessions',
  'touchSession',
  'revokeSession',
  'revokeAllForUser',

  'createRefreshToken',
  'findRefreshTokenByHash',
  'consumeRefreshToken',

  'createAuthToken',
  'findAuthToken',
  'consumeAuthToken',
  'consumeOutstandingAuthTokens',
]);
