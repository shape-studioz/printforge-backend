/**
 * One row per signed-in device — the *logical* session.
 *
 * It holds no token. The refresh tokens that belong to it live in `refresh_tokens`, one
 * row per issue, so a rotated token leaves a record behind instead of being overwritten.
 * That record is the whole basis of reuse detection: a token that no longer exists
 * anywhere cannot be recognised as stolen when it comes back.
 *
 * Keeping the session id stable also keeps the access token's `sid` stable across a
 * refresh, so an access token issued ten seconds before a rotation is still valid for
 * the rest of its fifteen minutes.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.user_sessions (
      id             UUID NOT NULL DEFAULT gen_random_uuid(),
      user_id        UUID NOT NULL,
      user_agent     TEXT,
      ip             INET,
      device_name    TEXT,
      app_version    TEXT,
      last_used_at   TIMESTAMPTZ,
      expires_at     TIMESTAMPTZ NOT NULL,
      revoked_at     TIMESTAMPTZ,
      revoked_reason TEXT,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT user_sessions_pkey PRIMARY KEY (id),
      CONSTRAINT user_sessions_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.user_sessions');
}
