/**
 * Why an account is suspended, and until when.
 *
 * `status = 'suspended'` already stops the account at the door; these columns are what
 * lets the door say something useful. A suspension with no reason and no end date is
 * indistinguishable from a bug, both to the person locked out and to the moderator
 * reading the account six weeks later.
 *
 * `suspended_until NULL` on a suspended account means indefinite — deliberate, and the
 * only state that needs a human to lift it.
 */

export async function up(sql) {
  await sql(`
    ALTER TABLE public.users
      ADD COLUMN IF NOT EXISTS suspended_at     TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS suspended_until  TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS suspended_reason TEXT,
      ADD COLUMN IF NOT EXISTS suspended_by     UUID
  `);

  await sql(`
    ALTER TABLE public.users
      DROP CONSTRAINT IF EXISTS users_suspended_by_fkey
  `);

  await sql(`
    ALTER TABLE public.users
      ADD CONSTRAINT users_suspended_by_fkey FOREIGN KEY (suspended_by)
        REFERENCES public.users (id) ON DELETE SET NULL
  `);
}

export async function down(sql) {
  await sql(`
    ALTER TABLE public.users
      DROP CONSTRAINT IF EXISTS users_suspended_by_fkey,
      DROP COLUMN IF EXISTS suspended_at,
      DROP COLUMN IF EXISTS suspended_until,
      DROP COLUMN IF EXISTS suspended_reason,
      DROP COLUMN IF EXISTS suspended_by
  `);
}
