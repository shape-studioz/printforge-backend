/** Admin listings and the "new makers" strip both read live accounts, newest first. */

export async function up(sql) {
  await sql('CREATE INDEX IF NOT EXISTS users_status_created_at_idx ON public.users (status ASC, created_at DESC)');
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "users_status_created_at_idx"');
}
