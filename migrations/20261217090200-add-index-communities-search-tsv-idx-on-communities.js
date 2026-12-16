/** Full-text search over a community's name and description. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS communities_search_tsv_idx
      ON public.communities USING GIN (search_tsv)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.communities_search_tsv_idx');
}
