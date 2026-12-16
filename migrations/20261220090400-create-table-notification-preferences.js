/**
 * Per-person mute switches.
 *
 * One row per person per type, written only when something is turned **off**. The
 * default is on, so an empty table means everybody gets everything — and adding a new
 * notification type does not need a backfill for every account in the product.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.notification_preferences (
      user_id    UUID NOT NULL,
      type       TEXT NOT NULL,
      in_app     BOOLEAN NOT NULL DEFAULT true,
      push       BOOLEAN NOT NULL DEFAULT true,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT notification_preferences_pkey PRIMARY KEY (user_id, type),
      CONSTRAINT notification_preferences_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.notification_preferences');
}
