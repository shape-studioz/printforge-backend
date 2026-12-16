/** A post's comment list, oldest first — a conversation reads downward. */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS comments_post_id_created_at_idx
       ON public.comments (post_id ASC, created_at ASC, id ASC)
     WHERE deleted_at IS NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "comments_post_id_created_at_idx"');
}
