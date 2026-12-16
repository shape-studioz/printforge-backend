/**
 * Verifying a Google ID token.
 *
 * Not a port in `application/services/`, because only one use case needs it and the
 * contract is a single function. It still lives out here so `google-auth-library` is
 * imported in exactly one file, and so the sign-in use case can be tested by passing a
 * stub that returns a payload.
 *
 * When no client id is configured the verifier reports itself unconfigured instead of
 * throwing at import time — Google sign-in is optional, the rest of auth is not.
 */
import { OAuth2Client } from 'google-auth-library';
import { UnauthorizedError } from '../../../application/errors/index.js';
import { createLogger } from '../../../infrastructure/logger/index.js';
import config from '../../../infrastructure/config/index.js';

const log = createLogger('google');

export function makeGoogleIdentityService({ clientIds = config.auth.googleClientIds } = {}) {
  const client = clientIds.length ? new OAuth2Client() : null;

  return {
    isConfigured: () => Boolean(client),

    /** @returns {Promise<{subject: string, email: string, emailVerified: boolean, name: string|null, picture: string|null}>} */
    async verifyIdToken(idToken) {
      let payload;
      try {
        const ticket = await client.verifyIdToken({ idToken, audience: clientIds });
        payload = ticket.getPayload();
      } catch (err) {
        log.warn({ err }, 'google id token rejected');
        throw new UnauthorizedError('That Google sign-in could not be verified.', 'GOOGLE_TOKEN_INVALID');
      }

      return {
        subject: payload?.sub ?? null,
        email: payload?.email ?? null,
        emailVerified: Boolean(payload?.email_verified),
        name: payload?.name?.trim() || null,
        picture: payload?.picture ?? null,
      };
    },
  };
}
