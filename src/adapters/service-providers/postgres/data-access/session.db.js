/**
 * Sessions, refresh tokens and single-use tokens, as SQL.
 *
 * A session is the *device*. A refresh token is a child row, so rotating one leaves the
 * previous row in place to be recognised if it is ever replayed. Collapsing the two
 * into one table — overwriting the hash in place on rotation — is what makes reuse
 * detection silently impossible, which is why they are separate here.
 */
import { query, queryOne, queryMany } from '../pool.js';

export function makeSessionDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    // ── Sessions ──────────────────────────────────────────────────────────────

    async createSession({ userId, expiresAt, userAgent, ip, deviceName, appVersion }) {
      return one(
        `INSERT INTO public.user_sessions
           (user_id, expires_at, user_agent, ip, device_name, app_version, last_used_at)
         VALUES ($1, $2, $3, $4, $5, $6, now())
         RETURNING id, user_id, expires_at, created_at`,
        [userId, expiresAt, userAgent ?? null, ip ?? null, deviceName ?? null, appVersion ?? null],
      );
    },

    async findSessionById(sessionId) {
      return one(
        `SELECT id, user_id, device_name, user_agent, ip, app_version,
                last_used_at, created_at, expires_at, revoked_at, revoked_reason
           FROM public.user_sessions
          WHERE id = $1`,
        [sessionId],
      );
    },

    async listLiveSessions(userId) {
      return many(
        `SELECT id, device_name, user_agent, ip, app_version, last_used_at, created_at, expires_at
           FROM public.user_sessions
          WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
          ORDER BY last_used_at DESC NULLS LAST, created_at DESC`,
        [userId],
      );
    },

    async touchSession({ sessionId, ip, userAgent, expiresAt }) {
      return one(
        `UPDATE public.user_sessions
            SET last_used_at = now(),
                expires_at   = GREATEST(expires_at, $4),
                ip           = COALESCE($2, ip),
                user_agent   = COALESCE($3, user_agent)
          WHERE id = $1 AND revoked_at IS NULL
          RETURNING id, user_id, expires_at`,
        [sessionId, ip ?? null, userAgent ?? null, expiresAt],
      );
    },

    /** Revokes a session and every refresh token under it. */
    async revokeSession(sessionId, reason) {
      await run(
        `UPDATE public.refresh_tokens
            SET revoked_at = now(), revoked_reason = $2
          WHERE session_id = $1 AND revoked_at IS NULL`,
        [sessionId, reason],
      );
      const result = await run(
        `UPDATE public.user_sessions
            SET revoked_at = now(), revoked_reason = $2
          WHERE id = $1 AND revoked_at IS NULL`,
        [sessionId, reason],
      );
      return result.rowCount;
    },

    async revokeAllForUser(userId, reason, exceptSessionId = null) {
      await run(
        `UPDATE public.refresh_tokens
            SET revoked_at = now(), revoked_reason = $2
          WHERE user_id = $1 AND revoked_at IS NULL
            AND ($3::UUID IS NULL OR session_id <> $3)`,
        [userId, reason, exceptSessionId],
      );
      const result = await run(
        `UPDATE public.user_sessions
            SET revoked_at = now(), revoked_reason = $2
          WHERE user_id = $1 AND revoked_at IS NULL AND ($3::UUID IS NULL OR id <> $3)`,
        [userId, reason, exceptSessionId],
      );
      return result.rowCount;
    },

    // ── Refresh tokens ────────────────────────────────────────────────────────

    async createRefreshToken({ sessionId, userId, tokenHash, expiresAt }) {
      return one(
        `INSERT INTO public.refresh_tokens (session_id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, $4)
         RETURNING id, session_id, user_id, expires_at, created_at`,
        [sessionId, userId, tokenHash, expiresAt],
      );
    },

    /** The token row plus everything the refresh path needs to decide, in one round trip. */
    async findRefreshTokenByHash(hash) {
      return one(
        `SELECT t.id, t.session_id, t.user_id, t.expires_at, t.used_at, t.revoked_at, t.revoked_reason,
                s.revoked_at AS session_revoked_at,
                s.expires_at AS session_expires_at,
                u.status     AS user_status,
                u.role       AS user_role
           FROM public.refresh_tokens t
           JOIN public.user_sessions s ON s.id = t.session_id
           JOIN public.users u         ON u.id = t.user_id
          WHERE t.token_hash = $1`,
        [hash],
      );
    },

    /**
     * Marks the presented token used and points it at its replacement.
     *
     * The `used_at IS NULL AND revoked_at IS NULL` guard is the concurrency control: two
     * requests racing with the same token mean only one UPDATE matches, and the loser is
     * treated as a replay.
     */
    async consumeRefreshToken({ tokenId, replacedById }) {
      return one(
        `UPDATE public.refresh_tokens
            SET used_at = now(), replaced_by_id = $2
          WHERE id = $1 AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now()
          RETURNING id, session_id, user_id`,
        [tokenId, replacedById ?? null],
      );
    },

    // ── Single-use tokens ─────────────────────────────────────────────────────

    async createAuthToken({ userId, type, tokenHash, expiresAt, ip }) {
      return one(
        `INSERT INTO public.auth_tokens (user_id, type, token_hash, expires_at, created_ip)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, user_id, type, expires_at`,
        [userId, type, tokenHash, expiresAt, ip ?? null],
      );
    },

    async findAuthToken({ type, tokenHash }) {
      return one(
        `SELECT id, user_id, type, expires_at, consumed_at
           FROM public.auth_tokens
          WHERE type = $1 AND token_hash = $2`,
        [type, tokenHash],
      );
    },

    /**
     * Consumes atomically: the UPDATE only matches an unconsumed, unexpired row, so two
     * requests racing with the same reset link cannot both succeed.
     */
    async consumeAuthToken(id) {
      return one(
        `UPDATE public.auth_tokens
            SET consumed_at = now()
          WHERE id = $1 AND consumed_at IS NULL AND expires_at > now()
          RETURNING id, user_id, type`,
        [id],
      );
    },

    /** Issuing a new token of a type retires the outstanding ones. */
    async consumeOutstandingAuthTokens(userId, type) {
      const result = await run(
        `UPDATE public.auth_tokens
            SET consumed_at = now()
          WHERE user_id = $1 AND type = $2 AND consumed_at IS NULL`,
        [userId, type],
      );
      return result.rowCount;
    },
  };
}

export const sessionDb = makeSessionDb();
