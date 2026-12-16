/** The history, newest first. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS print_logs_user_id_printed_at_idx
      ON public.print_logs (user_id, printed_at DESC, id DESC)
      WHERE deleted_at IS NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_logs_user_id_printed_at_idx');
}
