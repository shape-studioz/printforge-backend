/**
 * Signing and hashing tokens.
 *
 * The use cases talk about access tokens and opaque refresh tokens; JWT, SHA-256 and
 * the secret live in the adapter. That is also what makes a use case testable without
 * a real signature.
 */
import { definePort } from '../repositories/define-port.js';

export const TokenServicePort = definePort('TokenService', [
  'signAccessToken',
  'verifyAccessToken',
  'createOpaqueToken',
  'hashToken',
  'accessTokenLifetimeSeconds',
  'refreshTokenExpiry',
]);
