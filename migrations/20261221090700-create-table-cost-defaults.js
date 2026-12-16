/**
 * The constants behind the cost calculator.
 *
 * One row per person, with the service-wide fallback living in code. They are here
 * rather than in the app because an electricity rate that needs a store release to
 * change is an electricity rate that stays wrong — and because the same numbers have to
 * be used when the server totals a print's cost.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.cost_defaults (
      user_id                 UUID NOT NULL,
      electricity_per_kwh_cents INTEGER NOT NULL DEFAULT 15,
      printer_watts           INTEGER NOT NULL DEFAULT 120,
      machine_hourly_cents    INTEGER NOT NULL DEFAULT 0,
      labour_hourly_cents     INTEGER NOT NULL DEFAULT 0,
      failure_margin_percent  INTEGER NOT NULL DEFAULT 0,
      currency                TEXT NOT NULL DEFAULT 'USD',
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT cost_defaults_pkey PRIMARY KEY (user_id),
      CONSTRAINT cost_defaults_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT cost_defaults_rates_check CHECK (
        electricity_per_kwh_cents >= 0
        AND printer_watts BETWEEN 0 AND 10000
        AND machine_hourly_cents >= 0
        AND labour_hourly_cents >= 0
        AND failure_margin_percent BETWEEN 0 AND 100
      ),
      CONSTRAINT cost_defaults_currency_check CHECK (currency ~ '^[A-Z]{3}$')
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.cost_defaults');
}
