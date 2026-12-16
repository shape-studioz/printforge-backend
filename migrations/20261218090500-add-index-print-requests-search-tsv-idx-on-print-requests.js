/** Full-text over a request's title and notes. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS print_requests_search_tsv_idx
      ON public.print_requests USING GIN (search_tsv)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_requests_search_tsv_idx');
}
