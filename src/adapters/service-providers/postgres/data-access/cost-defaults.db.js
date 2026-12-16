/** The cost calculator's settings, as SQL. */
import { queryOne } from '../pool.js';

export function makeCostDefaultsDb({ one = queryOne } = {}) {
  return {
    async get(userId) {
      return one(
        `SELECT user_id, electricity_per_kwh_cents, printer_watts, machine_hourly_cents,
                labour_hourly_cents, failure_margin_percent, currency, updated_at
           FROM public.cost_defaults
          WHERE user_id = $1`,
        [userId],
      );
    },

    /**
     * Upsert, with every column coalesced to what is already there.
     *
     * A settings screen that saves one field should not blank the other five, and the
     * only way to guarantee that is for the statement itself to say so. On the insert
     * path the caller has already filled the gaps from the service-wide fallbacks, so
     * the first save never writes a null.
     */
    async upsert({ userId, fields }) {
      return one(
        `INSERT INTO public.cost_defaults
           (user_id, electricity_per_kwh_cents, printer_watts, machine_hourly_cents,
            labour_hourly_cents, failure_margin_percent, currency)
         VALUES ($1, $2::INTEGER, $3::INTEGER, $4::INTEGER, $5::INTEGER, $6::INTEGER, $7::TEXT)
         ON CONFLICT (user_id) DO UPDATE SET
           electricity_per_kwh_cents = COALESCE($2::INTEGER, public.cost_defaults.electricity_per_kwh_cents),
           printer_watts             = COALESCE($3::INTEGER, public.cost_defaults.printer_watts),
           machine_hourly_cents      = COALESCE($4::INTEGER, public.cost_defaults.machine_hourly_cents),
           labour_hourly_cents       = COALESCE($5::INTEGER, public.cost_defaults.labour_hourly_cents),
           failure_margin_percent    = COALESCE($6::INTEGER, public.cost_defaults.failure_margin_percent),
           currency                  = COALESCE($7::TEXT, public.cost_defaults.currency),
           updated_at                = now()
         RETURNING user_id, electricity_per_kwh_cents, printer_watts, machine_hourly_cents,
                   labour_hourly_cents, failure_margin_percent, currency, updated_at`,
        [
          userId,
          fields.electricityPerKwhCents ?? null,
          fields.printerWatts ?? null,
          fields.machineHourlyCents ?? null,
          fields.labourHourlyCents ?? null,
          fields.failureMarginPercent ?? null,
          fields.currency ?? null,
        ],
      );
    },
  };
}

export const costDefaultsDb = makeCostDefaultsDb();
