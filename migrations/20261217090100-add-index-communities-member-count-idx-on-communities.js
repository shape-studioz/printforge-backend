/** The directory's default order: biggest rooms first. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS communities_member_count_idx
      ON public.communities (member_count DESC, id DESC)
      WHERE deleted_at IS NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.communities_member_count_idx');
}
