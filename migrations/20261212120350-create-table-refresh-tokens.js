/**
 * One row per refresh token ever issued for a session.
 *
 * Refresh tokens are random bytes stored **hashed** — never JWTs. A JWT refresh token
 * cannot be revoked without a blocklist, and "sign out of all devices" has to work the
 * moment it is tapped. The hash means a database leak does not hand out live sessions.
 *
 * Rotation inserts a new row and marks the old one used; the old row stays. When a
 * token that is already used or revoked is presented again, that is a replay — the
 * token was stolen — and the whole session is revoked rather than just that row.
 *
 * `replaced_by_id` makes the chain walkable when working out how far back a compromise
 * goes.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.refresh_tokens (
      id             UUID NOT NULL DEFAULT gen_random_uuid(),
      session_id     UUID NOT NULL,
      user_id        UUID NOT NULL,
      token_hash     TEXT NOT NULL,
      expires_at     TIMESTAMPTZ NOT NULL,
      used_at        TIMESTAMPTZ,
      revoked_at     TIMESTAMPTZ,
      revoked_reason TEXT,
      replaced_by_id UUID,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id),
      CONSTRAINT refresh_tokens_token_hash_key UNIQUE (token_hash),
      CONSTRAINT refresh_tokens_session_id_fkey FOREIGN KEY (session_id)
        REFERENCES public.user_sessions (id) ON DELETE CASCADE,
      CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.refresh_tokens');
}
