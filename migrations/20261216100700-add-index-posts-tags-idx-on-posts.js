/** Tag filtering and the trending-tags rollup, both `tags && ARRAY[...]` or `UNNEST`. */

export async function up(sql) {
  await sql('CREATE INDEX IF NOT EXISTS posts_tags_idx ON public.posts USING GIN (tags)');
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "posts_tags_idx"');
}
