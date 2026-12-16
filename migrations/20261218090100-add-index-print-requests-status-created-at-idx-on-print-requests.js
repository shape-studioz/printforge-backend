/** The board: open requests, newest first. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS print_requests_status_created_at_idx
      ON public.print_requests (status, created_at DESC, id DESC)
      WHERE deleted_at IS NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_requests_status_created_at_idx');
}
