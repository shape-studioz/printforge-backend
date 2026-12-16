/** Full-text search over title and body, weighted so a title hit outranks a body hit. */

export async function up(sql) {
  await sql('CREATE INDEX IF NOT EXISTS posts_search_tsv_idx ON public.posts USING GIN (search_tsv)');
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "posts_search_tsv_idx"');
}
