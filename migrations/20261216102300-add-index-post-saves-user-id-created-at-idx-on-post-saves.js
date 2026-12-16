/** `/me/saved`, newest save first. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS post_saves_user_id_created_at_idx ON public.post_saves (user_id ASC, created_at DESC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "post_saves_user_id_created_at_idx"');
}
