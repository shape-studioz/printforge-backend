/** "My offers" on the maker's side. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS print_request_offers_maker_id_idx
      ON public.print_request_offers (maker_id, created_at DESC, id DESC)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_request_offers_maker_id_idx');
}
