/**
 * Private accounts.
 *
 * A boolean on the person rather than a visibility on every post they wrote: switching
 * an account to private has to cover what is already published, and rewriting a thousand
 * posts to do it could never be undone faithfully.
 */

export async function up(sql) {
  await sql('ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE');
}

export async function down(sql) {
  await sql('ALTER TABLE public.users DROP COLUMN IF EXISTS is_private');
}
