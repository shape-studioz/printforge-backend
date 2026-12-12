/**
 * The machines a person says they own.
 *
 * One row per *configuration*, not per model: five identical A1s are one row with
 * `quantity = 5`, but an A1 with a 0.4 nozzle and an A1 with a 0.6 are two rows. The app
 * already works this way (`OwnedPrinter.rowId` in Content.kt) because the distinction
 * matters to whoever is answering your question.
 *
 * The id is server-assigned. The app currently builds `printerId + "#" + index`, which
 * collides after a delete-then-add.
 *
 * `printer_id` references the catalog, and the catalog never deletes rows — a retired
 * machine is `is_active = false` — so a profile cannot be broken by a catalog edit.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.user_printers (
      id           UUID NOT NULL DEFAULT gen_random_uuid(),
      user_id      UUID NOT NULL,
      printer_id   TEXT NOT NULL,
      display_name TEXT,
      nozzle_mm    NUMERIC(3, 2),
      quantity     INTEGER NOT NULL DEFAULT 1,
      position     INTEGER NOT NULL DEFAULT 0,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT user_printers_pkey PRIMARY KEY (id),
      CONSTRAINT user_printers_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT user_printers_printer_id_fkey FOREIGN KEY (printer_id)
        REFERENCES public.printer_models (id) ON DELETE RESTRICT,
      CONSTRAINT user_printers_quantity_check CHECK (quantity BETWEEN 1 AND 999),
      CONSTRAINT user_printers_nozzle_check CHECK (nozzle_mm IS NULL OR nozzle_mm BETWEEN 0.1 AND 2.0)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.user_printers');
}
