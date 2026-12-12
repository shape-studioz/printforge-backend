/** "Your devices", and the bulk revoke that sign-out-everywhere runs. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS user_sessions_user_id_created_at_idx ON public.user_sessions (user_id ASC, created_at DESC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "user_sessions_user_id_created_at_idx"');
}
