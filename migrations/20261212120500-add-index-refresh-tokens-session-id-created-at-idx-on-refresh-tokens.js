/** Revoking a session revokes its outstanding tokens, and the chain is walked by session. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS refresh_tokens_session_id_created_at_idx ON public.refresh_tokens (session_id ASC, created_at DESC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "refresh_tokens_session_id_created_at_idx"');
}
