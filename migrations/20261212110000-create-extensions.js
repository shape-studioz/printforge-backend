/**
 * Extensions the schema depends on.
 *
 * - `pgcrypto` for `gen_random_uuid()`. Postgres 13+ has it built in, but the explicit
 *   extension keeps the schema portable to managed providers pinned to older versions.
 * - `citext` for emails and usernames: case-insensitive uniqueness belongs in the column
 *   type, not in every query that forgets to `lower()`.
 * - `pg_trgm` for the printer catalog's fuzzy search — 543 machines with aliases like
 *   "ender 3 v3 se" need trigram matching, not LIKE.
 */

export async function up(sql) {
  await sql('CREATE EXTENSION IF NOT EXISTS pgcrypto');
  await sql('CREATE EXTENSION IF NOT EXISTS citext');
  await sql('CREATE EXTENSION IF NOT EXISTS pg_trgm');
}

export async function down(sql) {
  // Extensions are shared; dropping them could break anything else in the database.
  // The down is intentionally a no-op beyond a comment.
  await sql('SELECT 1');
}
