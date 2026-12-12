/** Brand filter on the printer picker's grid of popular brands. */

export async function up(sql) {
  await sql('CREATE INDEX IF NOT EXISTS printer_models_brand_tech_idx ON public.printer_models (brand ASC, tech ASC)');
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "printer_models_brand_tech_idx"');
}
