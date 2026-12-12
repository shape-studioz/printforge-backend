/**
 * People search ("@who answered that?") matches on display name, which means a leading
 * wildcard, which only a trigram index can serve.
 */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS users_display_name_trgm_idx ON public.users USING gin (display_name gin_trgm_ops)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "users_display_name_trgm_idx"');
}
