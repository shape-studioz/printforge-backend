/** "Communities I started" on a profile. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS communities_created_by_idx
      ON public.communities (created_by, created_at DESC)
      WHERE deleted_at IS NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.communities_created_by_idx');
}
