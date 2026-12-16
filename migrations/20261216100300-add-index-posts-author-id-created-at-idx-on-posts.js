/** A profile's "Posts" tab, and `/me/activity`. */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS posts_author_id_created_at_idx
       ON public.posts (author_id ASC, created_at DESC, id DESC)
     WHERE deleted_at IS NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "posts_author_id_created_at_idx"');
}
