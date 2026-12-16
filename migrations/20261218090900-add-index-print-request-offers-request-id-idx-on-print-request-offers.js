/** The requester's list of offers, cheapest first. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS print_request_offers_request_id_idx
      ON public.print_request_offers (request_id, price_cents, id)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_request_offers_request_id_idx');
}
