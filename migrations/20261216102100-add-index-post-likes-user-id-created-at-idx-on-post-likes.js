/** Viewer state across a whole feed page in one query, rather than one query per card. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS post_likes_user_id_created_at_idx ON public.post_likes (user_id ASC, created_at DESC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "post_likes_user_id_created_at_idx"');
}
