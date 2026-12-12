/**
 * The other direction: "fixes for your printer" on Home needs everyone who owns a given
 * machine, and the foreign key's RESTRICT check reads this way too.
 */

export async function up(sql) {
  await sql('CREATE INDEX IF NOT EXISTS user_printers_printer_id_idx ON public.user_printers (printer_id ASC)');
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "user_printers_printer_id_idx"');
}
