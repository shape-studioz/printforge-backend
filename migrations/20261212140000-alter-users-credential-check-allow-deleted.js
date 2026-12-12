/**
 * `users_credential_check` requires every account to keep a way to sign in — a password
 * hash or a Google subject — so an account cannot be left unreachable by a bad write.
 *
 * Deleting an account clears both, on purpose: a soft-deleted row keeps authorship of
 * its posts but must not keep credentials or anything personal. That made the delete
 * fail the constraint and return a 409.
 *
 * The rule still holds for every live account; it simply stops applying once the row is
 * tombstoned. Checked in `status`, not by dropping the constraint, so a live account
 * with no credentials remains impossible.
 */

export async function up(sql) {
  await sql('ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_credential_check');
  await sql(`
    ALTER TABLE public.users
      ADD CONSTRAINT users_credential_check
      CHECK (status = 'deleted' OR password_hash IS NOT NULL OR google_sub IS NOT NULL)
  `);
}

export async function down(sql) {
  await sql('ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_credential_check');
  await sql(`
    ALTER TABLE public.users
      ADD CONSTRAINT users_credential_check
      CHECK (password_hash IS NOT NULL OR google_sub IS NOT NULL)
  `);
}
