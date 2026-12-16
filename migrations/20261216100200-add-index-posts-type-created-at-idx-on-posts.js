/** Explore's two tabs: Showcase and Forge Help are each one `type` filter. */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS posts_type_created_at_idx
       ON public.posts (type ASC, created_at DESC, id DESC)
     WHERE deleted_at IS NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "posts_type_created_at_idx"');
}
