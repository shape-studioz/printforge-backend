/** "Jobs I won" — a maker's side of the board. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS print_requests_accepted_maker_id_idx
      ON public.print_requests (accepted_maker_id, created_at DESC)
      WHERE deleted_at IS NULL AND accepted_maker_id IS NOT NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_requests_accepted_maker_id_idx');
}
