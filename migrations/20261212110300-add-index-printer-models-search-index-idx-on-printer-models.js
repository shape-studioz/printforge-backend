/**
 * Trigram index for the picker's type-ahead. GIN over `search_index` makes
 * `search_index LIKE '%ender3%'` an index scan; a btree could not help a leading `%`.
 */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS printer_models_search_index_idx ON public.printer_models USING gin (search_index gin_trgm_ops)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "printer_models_search_index_idx"');
}
