/**
 * Where to push.
 *
 * The FCM token is the primary key, not `(user_id, token)`: a token identifies an app
 * install, and the same install can be signed into a different account. Making the
 * token unique means signing in moves it rather than duplicating it — which is the
 * difference between "my ex-colleague's phone stopped buzzing" and a support ticket
 * about someone else's notifications.
 *
 * `failed_at` and `failure_count` are how a token gets retired: FCM says
 * `UNREGISTERED`, we stop sending, and the row is swept later rather than deleted mid
 * fan-out.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.device_tokens (
      token         TEXT NOT NULL,
      user_id       UUID NOT NULL,
      platform      TEXT NOT NULL DEFAULT 'android',
      app_version   TEXT,
      locale        TEXT,
      last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      failure_count INTEGER NOT NULL DEFAULT 0,
      failed_at     TIMESTAMPTZ,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT device_tokens_pkey PRIMARY KEY (token),
      CONSTRAINT device_tokens_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT device_tokens_platform_check CHECK (platform IN ('android', 'ios', 'web')),
      CONSTRAINT device_tokens_token_check CHECK (char_length(token) BETWEEN 10 AND 4096),
      CONSTRAINT device_tokens_failure_count_check CHECK (failure_count >= 0)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.device_tokens');
}
