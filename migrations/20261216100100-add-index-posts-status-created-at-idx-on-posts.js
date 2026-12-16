/**
 * The feed and every filtered listing: newest first, deleted rows never considered.
 *
 * Partial on `deleted_at IS NULL` because a soft-deleted post is invisible everywhere
 * except moderation — keeping them out of the index keeps it the size of what is
 * actually served.
 */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS posts_status_created_at_idx
       ON public.posts (status ASC, created_at DESC, id DESC)
     WHERE deleted_at IS NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "posts_status_created_at_idx"');
}
