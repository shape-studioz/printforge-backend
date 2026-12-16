/**
 * `print_requests.accepted_offer_id` points at a row in a table that did not exist when
 * the request table was created — the same circular reference as a post and its
 * accepted answer, resolved the same way.
 *
 * `ON DELETE SET NULL` cannot fire in practice (offers cascade from the request), but
 * it is the honest answer to "what if the row goes".
 */

export async function up(sql) {
  await sql(`
    ALTER TABLE public.print_requests
      ADD CONSTRAINT print_requests_accepted_offer_id_fkey FOREIGN KEY (accepted_offer_id)
        REFERENCES public.print_request_offers (id) ON DELETE SET NULL
  `);
}

export async function down(sql) {
  await sql('ALTER TABLE public.print_requests DROP CONSTRAINT IF EXISTS print_requests_accepted_offer_id_fkey');
}
