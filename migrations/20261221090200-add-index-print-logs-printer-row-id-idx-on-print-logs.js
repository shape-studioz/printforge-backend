/** "What has this machine run?" — the per-printer view and its failure rate. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS print_logs_printer_row_id_idx
      ON public.print_logs (printer_row_id, printed_at DESC)
      WHERE deleted_at IS NULL AND printer_row_id IS NOT NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_logs_printer_row_id_idx');
}
