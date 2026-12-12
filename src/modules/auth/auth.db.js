/**
 * Identity data access: users, sessions, single-use tokens. SQL only.
 */
import { query, queryOne, queryMany } from '../../db/pool.js';

/** The column list every "a user" response is built from. Kept in one place so a new column is added once. */
export const USER_COLUMNS = `
  id, email, display_name, username, bio, photo_url, photo_media_id, mobile, location,
  gender, user_type, experience_level, role, status, email_verified_at,
  onboarding_step, onboarding_completed_at, last_seen_at, created_at, updated_at
`;

export function makeAuthDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    async findUserByEmail(email) {
      return one(
        `SELECT ${USER_COLUMNS}, password_hash, google_sub
           FROM public.users
          WHERE email = $1 AND status <> 'deleted'`,
        [email],
      );
    },

    async findUserById(id) {
      return one(`SELECT ${USER_COLUMNS} FROM public.users WHERE id = $1 AND status <> 'deleted'`, [id]);
    },

    async findUserByGoogleSub(sub) {
      return one(
        `SELECT ${USER_COLUMNS}, password_hash, google_sub
           FROM public.users
          WHERE google_sub = $1 AND status <> 'deleted'`,
        [sub],
      );
    },

    /**
     * Creates the account and its counters row in one statement.
     *
     * The stats row is part of the insert rather than a follow-up call so it cannot be
     * skipped by a caller that forgets: every read of a profile then joins a row that is
     * guaranteed to exist, with no "missing row" branch anywhere above this line.
     */
    async createUser({ email, passwordHash, googleSub, displayName, username, photoUrl, mobile, emailVerifiedAt }) {
      return one(
        `WITH new_user AS (
           INSERT INTO public.users
             (email, password_hash, google_sub, display_name, username, photo_url, mobile, email_verified_at,
              onboarding_step)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'role')
           RETURNING *
         ), new_stats AS (
           INSERT INTO public.user_stats (user_id)
           SELECT id FROM new_user
           ON CONFLICT (user_id) DO NOTHING
         )
         SELECT ${USER_COLUMNS} FROM new_user`,
        [email, passwordHash ?? null, googleSub ?? null, displayName, username ?? null, photoUrl ?? null, mobile ?? null, emailVerifiedAt ?? null],
      );
    },

    /** Links a Google identity onto an account that was created with a password. */
    async linkGoogleSub({ userId, googleSub, photoUrl }) {
      return one(
        `UPDATE public.users
            SET google_sub = $2,
                photo_url  = COALESCE(photo_url, $3),
                email_verified_at = COALESCE(email_verified_at, now()),
                updated_at = now()
          WHERE id = $1
          RETURNING ${USER_COLUMNS}`,
        [userId, googleSub, photoUrl ?? null],
      );
    },

    async setPasswordHash(userId, passwordHash) {
      return one(
        `UPDATE public.users SET password_hash = $2, updated_at = now() WHERE id = $1 RETURNING id`,
        [userId, passwordHash],
      );
    },

    async markEmailVerified(userId) {
      return one(
        `UPDATE public.users
            SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now()
          WHERE id = $1
          RETURNING ${USER_COLUMNS}`,
        [userId],
      );
    },

    async touchLastSeen(userId) {
      return run('UPDATE public.users SET last_seen_at = now() WHERE id = $1', [userId]);
    },

    async usernameTaken(username, exceptUserId = null) {
      const row = await one(
        `SELECT 1 AS taken FROM public.users WHERE username = $1 AND ($2::UUID IS NULL OR id <> $2)`,
        [username, exceptUserId],
      );
      return Boolean(row);
    },

    // ── Sessions and refresh tokens ────────────────────────────────────────────

    /**
     * A session is the device. The refresh token is a child row, so rotating one leaves
     * the previous row in place to be recognised if it is ever replayed.
     */
    async createSession({ userId, expiresAt, userAgent, ip, deviceName, appVersion }) {
      return one(
        `INSERT INTO public.user_sessions
           (user_id, expires_at, user_agent, ip, device_name, app_version, last_used_at)
         VALUES ($1, $2, $3, $4, $5, $6, now())
         RETURNING id, user_id, expires_at, created_at`,
        [userId, expiresAt, userAgent ?? null, ip ?? null, deviceName ?? null, appVersion ?? null],
      );
    },

    async createRefreshToken({ sessionId, userId, tokenHash, expiresAt }) {
      return one(
        `INSERT INTO public.refresh_tokens (session_id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, $4)
         RETURNING id, session_id, user_id, expires_at, created_at`,
        [sessionId, userId, tokenHash, expiresAt],
      );
    },

    /** The token row plus everything the refresh path needs to decide, in one round trip. */
    async findRefreshToken(hash) {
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

    /** Revokes a session and every refresh token under it, in one statement each. */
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

    async listSessions(userId) {
      return many(
        `SELECT id, device_name, user_agent, ip, app_version, last_used_at, created_at, expires_at
           FROM public.user_sessions
          WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
          ORDER BY last_used_at DESC NULLS LAST, created_at DESC`,
        [userId],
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
    async consumeOutstandingTokens(userId, type) {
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

export const authDb = makeAuthDb();
