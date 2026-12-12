/** Explore renders the taxonomy grouped and ordered, filtered to the tech the user owns. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS symptoms_technology_sort_order_idx ON public.symptoms (technology ASC, sort_order ASC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "symptoms_technology_sort_order_idx"');
}
