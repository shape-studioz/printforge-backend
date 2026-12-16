/**
 * "Find a Maker": someone needs a thing printed and does not own a printer.
 *
 * Money is stored in **minor units as an integer** (`budget_min_cents`), never as a
 * float. 19.99 does not exist in binary floating point, and a marketplace that rounds
 * a few cents the wrong way loses the argument with its users every time.
 *
 * `lat`/`lng` are plain numerics rather than PostGIS: the only question asked of them
 * is "within N km", which a bounding box plus a Haversine ordering answers well enough
 * at this size. PostGIS is a dependency to add when the data justifies it, not before.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.print_requests (
      id               UUID NOT NULL DEFAULT gen_random_uuid(),
      requester_id     UUID NOT NULL,
      title            TEXT NOT NULL,
      notes            TEXT NOT NULL DEFAULT '',
      status           TEXT NOT NULL DEFAULT 'open',
      quantity         INTEGER NOT NULL DEFAULT 1,
      material_id      TEXT,
      filament_brand   TEXT,
      color_name       TEXT,
      tech             TEXT,
      weight_grams     NUMERIC(10, 2),
      est_time_hours   NUMERIC(10, 2),
      deadline         DATE,
      fulfillment      TEXT NOT NULL DEFAULT 'either',
      budget_min_cents INTEGER,
      budget_max_cents INTEGER,
      currency         TEXT NOT NULL DEFAULT 'USD',
      city             TEXT,
      country          TEXT,
      lat              NUMERIC(9, 6),
      lng              NUMERIC(9, 6),
      offer_count      INTEGER NOT NULL DEFAULT 0,
      accepted_offer_id UUID,
      accepted_maker_id UUID,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
      completed_at     TIMESTAMPTZ,
      cancelled_at     TIMESTAMPTZ,
      deleted_at       TIMESTAMPTZ,
      search_tsv       TSVECTOR GENERATED ALWAYS AS (
                         setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
                         setweight(to_tsvector('english', coalesce(notes, '')), 'B')
                       ) STORED,
      CONSTRAINT print_requests_pkey PRIMARY KEY (id),
      CONSTRAINT print_requests_requester_id_fkey FOREIGN KEY (requester_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT print_requests_material_id_fkey FOREIGN KEY (material_id)
        REFERENCES public.materials (id) ON DELETE SET NULL,
      CONSTRAINT print_requests_accepted_maker_id_fkey FOREIGN KEY (accepted_maker_id)
        REFERENCES public.users (id) ON DELETE SET NULL,
      CONSTRAINT print_requests_title_check CHECK (char_length(title) BETWEEN 5 AND 200),
      CONSTRAINT print_requests_notes_check CHECK (char_length(notes) <= 8000),
      CONSTRAINT print_requests_quantity_check CHECK (quantity BETWEEN 1 AND 10000),
      CONSTRAINT print_requests_status_check CHECK (
        status IN ('open', 'in_discussion', 'accepted', 'in_progress', 'completed', 'cancelled')
      ),
      CONSTRAINT print_requests_fulfillment_check CHECK (fulfillment IN ('pickup', 'ship', 'either')),
      CONSTRAINT print_requests_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
      CONSTRAINT print_requests_budget_check CHECK (
        (budget_min_cents IS NULL OR budget_min_cents >= 0)
        AND (budget_max_cents IS NULL OR budget_max_cents >= 0)
        AND (budget_min_cents IS NULL OR budget_max_cents IS NULL OR budget_min_cents <= budget_max_cents)
      ),
      CONSTRAINT print_requests_offer_count_check CHECK (offer_count >= 0),
      -- An accepted request names its maker, and a request with a maker is at least
      -- accepted. Either half alone is a row nobody can render.
      CONSTRAINT print_requests_accepted_check CHECK (
        (accepted_offer_id IS NULL) = (accepted_maker_id IS NULL)
      )
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.print_requests');
}
