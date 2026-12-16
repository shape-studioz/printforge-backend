/** Viewer state for a whole comment list in one query. */

export async function up(sql) {
  await sql('CREATE INDEX IF NOT EXISTS comment_likes_user_id_idx ON public.comment_likes (user_id ASC)');
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "comment_likes_user_id_idx"');
}
