/**
 * Where a spool's grams went.
 *
 * Append-only by intent: a usage row is a fact about something that happened, and the
 * spool's `remaining_grams` is the running total. A correction is a negative row rather
 * than an edit, so the history reads as what actually occurred — including the mistake
 * and the fix.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.filament_usage (
      id           UUID NOT NULL DEFAULT gen_random_uuid(),
      spool_id     UUID NOT NULL,
      user_id      UUID NOT NULL,
      print_log_id UUID,
      grams        NUMERIC(10, 2) NOT NULL,
      note         TEXT NOT NULL DEFAULT '',
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT filament_usage_pkey PRIMARY KEY (id),
      CONSTRAINT filament_usage_spool_id_fkey FOREIGN KEY (spool_id)
        REFERENCES public.filament_spools (id) ON DELETE CASCADE,
      CONSTRAINT filament_usage_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT filament_usage_print_log_id_fkey FOREIGN KEY (print_log_id)
        REFERENCES public.print_logs (id) ON DELETE SET NULL,
      CONSTRAINT filament_usage_grams_check CHECK (grams <> 0 AND grams BETWEEN -100000 AND 100000),
      CONSTRAINT filament_usage_note_check CHECK (char_length(note) <= 500)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.filament_usage');
}
