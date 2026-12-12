/**
 * The person.
 *
 * Shape notes that are decisions, not defaults:
 *
 * - `password_hash` is nullable. Someone who signs up with Google has no password, and
 *   a placeholder hash would be a lie the login path has to keep checking around.
 * - `email` and `username` are CITEXT. Case-insensitive uniqueness belongs in the column
 *   type; relying on every query to remember `lower()` is how duplicate accounts appear.
 * - `status` carries 'deleted' rather than the row being removed. Posts, answers and
 *   accepted-answer credit all reference the author; a hard delete would either cascade
 *   away other people's threads or break the foreign keys holding them together.
 * - `onboarding_step` mirrors `OnboardingStep` in the app's SessionStore, so setup can
 *   resume on another device instead of restarting. Today the app keeps this in local
 *   DataStore and loses it on reinstall.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.users (
      id                      UUID NOT NULL DEFAULT gen_random_uuid(),
      email                   CITEXT NOT NULL,
      password_hash           TEXT,
      google_sub              TEXT,
      display_name            TEXT NOT NULL,
      username                CITEXT,
      bio                     TEXT NOT NULL DEFAULT '',
      photo_url               TEXT,
      photo_media_id          UUID,
      mobile                  TEXT,
      location                TEXT NOT NULL DEFAULT '',
      gender                  TEXT,
      user_type               TEXT,
      experience_level        TEXT,
      role                    TEXT NOT NULL DEFAULT 'user',
      status                  TEXT NOT NULL DEFAULT 'active',
      email_verified_at       TIMESTAMPTZ,
      onboarding_step         TEXT NOT NULL DEFAULT 'tutorial',
      onboarding_completed_at TIMESTAMPTZ,
      last_seen_at            TIMESTAMPTZ,
      created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
      deleted_at              TIMESTAMPTZ,
      CONSTRAINT users_pkey PRIMARY KEY (id),
      CONSTRAINT users_email_key UNIQUE (email),
      CONSTRAINT users_username_key UNIQUE (username),
      CONSTRAINT users_google_sub_key UNIQUE (google_sub),
      CONSTRAINT users_role_check CHECK (role IN ('user', 'moderator', 'admin')),
      CONSTRAINT users_status_check CHECK (status IN ('active', 'suspended', 'deleted')),
      CONSTRAINT users_user_type_check CHECK (user_type IS NULL OR user_type IN ('owner', 'explorer')),
      CONSTRAINT users_experience_check CHECK (
        experience_level IS NULL OR experience_level IN ('beginner', 'intermediate', 'advanced', 'professional')
      ),
      CONSTRAINT users_onboarding_step_check CHECK (
        onboarding_step IN ('tutorial', 'login', 'role', 'basic_info', 'printers', 'filaments', 'interests', 'done')
      ),
      -- Every account must be reachable one way or the other, or it can never sign in again.
      CONSTRAINT users_credential_check CHECK (password_hash IS NOT NULL OR google_sub IS NOT NULL),
      CONSTRAINT users_username_format_check CHECK (
        username IS NULL OR username ~ '^[a-zA-Z0-9_.]{3,30}$'
      )
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.users');
}
