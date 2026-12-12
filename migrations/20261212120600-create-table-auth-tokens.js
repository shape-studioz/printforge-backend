/**
 * Single-use tokens for email verification and password reset.
 *
 * Stored hashed for the same reason refresh tokens are: the plaintext only ever exists
 * in the email that was sent. `consumed_at` makes them single-use, which is what stops a
 * reset link in a forwarded email from working twice.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.auth_tokens (
      id          UUID NOT NULL DEFAULT gen_random_uuid(),
      user_id     UUID NOT NULL,
      type        TEXT NOT NULL,
      token_hash  TEXT NOT NULL,
      expires_at  TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ,
      created_ip  INET,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT auth_tokens_pkey PRIMARY KEY (id),
      CONSTRAINT auth_tokens_token_hash_key UNIQUE (token_hash),
      CONSTRAINT auth_tokens_type_check CHECK (type IN ('email_verify', 'password_reset')),
      CONSTRAINT auth_tokens_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.auth_tokens');
}
