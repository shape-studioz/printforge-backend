/** Issuing a new reset invalidates the outstanding ones for that user and type. */

export async function up(sql) {
  await sql('CREATE INDEX IF NOT EXISTS auth_tokens_user_id_type_idx ON public.auth_tokens (user_id ASC, type ASC)');
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "auth_tokens_user_id_type_idx"');
}
