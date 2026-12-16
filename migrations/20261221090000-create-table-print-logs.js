/**
 * A record of a print that was actually run.
 *
 * This is the one table in the product that is purely the owner's own: nobody else
 * reads it, nothing aggregates across people. It earns its place because the questions
 * it answers — "what did I run on this machine, how long did it take, what did it cost"
 * — are the ones makers currently answer with a notebook.
 *
 * Costs are integer minor units, like everywhere else money appears here. They are
 * stored rather than recomputed so that a log from last year still shows what it cost
 * then, not what the same print would cost at today's electricity rate.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.print_logs (
      id               UUID NOT NULL DEFAULT gen_random_uuid(),
      user_id          UUID NOT NULL,
      printer_row_id   UUID,
      material_id      TEXT,
      spool_id         UUID,
      post_id          UUID,
      print_request_id UUID,
      title            TEXT NOT NULL,
      notes            TEXT NOT NULL DEFAULT '',
      result           TEXT NOT NULL DEFAULT 'success',
      failure_reason   TEXT,
      duration_minutes INTEGER,
      weight_grams     NUMERIC(10, 2),
      layer_height_mm  NUMERIC(5, 3),
      nozzle_mm        NUMERIC(5, 2),
      material_cost_cents   INTEGER NOT NULL DEFAULT 0,
      electricity_cost_cents INTEGER NOT NULL DEFAULT 0,
      other_cost_cents      INTEGER NOT NULL DEFAULT 0,
      currency         TEXT NOT NULL DEFAULT 'USD',
      printed_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
      created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
      deleted_at       TIMESTAMPTZ,
      CONSTRAINT print_logs_pkey PRIMARY KEY (id),
      CONSTRAINT print_logs_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT print_logs_printer_row_id_fkey FOREIGN KEY (printer_row_id)
        REFERENCES public.user_printers (id) ON DELETE SET NULL,
      CONSTRAINT print_logs_material_id_fkey FOREIGN KEY (material_id)
        REFERENCES public.materials (id) ON DELETE SET NULL,
      CONSTRAINT print_logs_post_id_fkey FOREIGN KEY (post_id)
        REFERENCES public.posts (id) ON DELETE SET NULL,
      CONSTRAINT print_logs_print_request_id_fkey FOREIGN KEY (print_request_id)
        REFERENCES public.print_requests (id) ON DELETE SET NULL,
      CONSTRAINT print_logs_title_check CHECK (char_length(title) BETWEEN 1 AND 200),
      CONSTRAINT print_logs_notes_check CHECK (char_length(notes) <= 8000),
      CONSTRAINT print_logs_result_check CHECK (result IN ('success', 'partial', 'failed', 'cancelled')),
      CONSTRAINT print_logs_duration_check CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 0 AND 100000),
      CONSTRAINT print_logs_costs_check CHECK (
        material_cost_cents >= 0 AND electricity_cost_cents >= 0 AND other_cost_cents >= 0
      ),
      CONSTRAINT print_logs_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
      -- A failure reason without a failure, or a failure without one, is a half-filled
      -- form that makes the history useless to read back.
      CONSTRAINT print_logs_failure_reason_check CHECK (
        failure_reason IS NULL OR result IN ('partial', 'failed')
      )
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.print_logs');
}
