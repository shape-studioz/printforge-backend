/**
 * One live offer per maker per request.
 *
 * A unique *partial* index rather than a table constraint: a maker who withdrew may bid
 * again, and the old row stays for the record. Only `pending` and `accepted` are live.
 */
export async function up(sql) {
  await sql(`
    CREATE UNIQUE INDEX IF NOT EXISTS print_request_offers_live_idx
      ON public.print_request_offers (request_id, maker_id)
      WHERE status IN ('pending', 'accepted')
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_request_offers_live_idx');
}
