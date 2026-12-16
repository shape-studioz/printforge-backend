/** The thread that opened when an offer was accepted. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS conversations_print_request_id_idx
      ON public.conversations (print_request_id)
      WHERE print_request_id IS NOT NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.conversations_print_request_id_idx');
}
