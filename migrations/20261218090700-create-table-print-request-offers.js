/**
 * A maker's bid on a request.
 *
 * `UNIQUE (request_id, maker_id)` where the offer is live: one standing offer per maker
 * per request. Without it a maker can bid five times and fill the requester's screen,
 * and the offer count stops meaning anything.
 *
 * A withdrawn or declined offer is kept, not deleted — the requester should be able to
 * see that someone offered and pulled out, and the maker should not be able to erase a
 * price they quoted.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.print_request_offers (
      id           UUID NOT NULL DEFAULT gen_random_uuid(),
      request_id   UUID NOT NULL,
      maker_id     UUID NOT NULL,
      price_cents  INTEGER NOT NULL,
      currency     TEXT NOT NULL DEFAULT 'USD',
      eta_days     INTEGER,
      message      TEXT NOT NULL DEFAULT '',
      status       TEXT NOT NULL DEFAULT 'pending',
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT print_request_offers_pkey PRIMARY KEY (id),
      CONSTRAINT print_request_offers_request_id_fkey FOREIGN KEY (request_id)
        REFERENCES public.print_requests (id) ON DELETE CASCADE,
      CONSTRAINT print_request_offers_maker_id_fkey FOREIGN KEY (maker_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT print_request_offers_price_check CHECK (price_cents >= 0),
      CONSTRAINT print_request_offers_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
      CONSTRAINT print_request_offers_eta_check CHECK (eta_days IS NULL OR eta_days BETWEEN 0 AND 365),
      CONSTRAINT print_request_offers_message_check CHECK (char_length(message) <= 4000),
      CONSTRAINT print_request_offers_status_check CHECK (
        status IN ('pending', 'accepted', 'declined', 'withdrawn')
      )
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.print_request_offers');
}
