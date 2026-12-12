/**
 * The printer catalog — the 543 rows that ship as `assets/printers.csv` in the app.
 *
 * The id stays the human-readable slug the app already uses (`bambu-lab-a1`), so an
 * installed client's bundled CSV and the server agree without a mapping table.
 *
 * `search_index` is denormalised on purpose: every alias joined, lowercased and
 * hyphen-flattened, built once at seed time, so search is one trigram scan rather than
 * an unnest-and-compare per keystroke. The app already computes exactly this string.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.printer_models (
      id            TEXT NOT NULL,
      brand         TEXT NOT NULL,
      model         TEXT NOT NULL,
      tech          TEXT NOT NULL,
      lifecycle     TEXT NOT NULL DEFAULT 'unknown',
      aliases       TEXT[] NOT NULL DEFAULT '{}',
      search_index  TEXT NOT NULL,
      is_active     BOOLEAN NOT NULL DEFAULT true,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT printer_models_pkey PRIMARY KEY (id),
      CONSTRAINT printer_models_tech_check CHECK (tech IN ('FFF', 'RESIN')),
      CONSTRAINT printer_models_lifecycle_check
        CHECK (lifecycle IN ('current', 'legacy', 'community', 'unknown'))
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.printer_models');
}
