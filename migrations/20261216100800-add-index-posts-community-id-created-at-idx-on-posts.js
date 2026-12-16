/** A community's own feed. Filled in phase 6; the column and index belong with posts. */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS posts_community_id_created_at_idx
       ON public.posts (community_id ASC, created_at DESC)
     WHERE deleted_at IS NULL AND community_id IS NOT NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "posts_community_id_created_at_idx"');
}
