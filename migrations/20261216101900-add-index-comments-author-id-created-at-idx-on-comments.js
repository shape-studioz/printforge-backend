/** `/me/activity?filter=comments`. */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS comments_author_id_created_at_idx
       ON public.comments (author_id ASC, created_at DESC, id DESC)
     WHERE deleted_at IS NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "comments_author_id_created_at_idx"');
}
