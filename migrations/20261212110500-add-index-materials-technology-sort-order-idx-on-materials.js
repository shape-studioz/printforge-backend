/** The filament screen lists one technology at a time, in curated order. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS materials_technology_sort_order_idx ON public.materials (technology ASC, sort_order ASC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "materials_technology_sort_order_idx"');
}
