/** "My requests". */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS print_requests_requester_id_idx
      ON public.print_requests (requester_id, created_at DESC, id DESC)
      WHERE deleted_at IS NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_requests_requester_id_idx');
}
