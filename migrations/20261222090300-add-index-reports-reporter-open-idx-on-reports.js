/**
 * One open report per person per target.
 *
 * Partial on the open states, so reporting the same post again after it was dismissed
 * is allowed — it may have changed — while hammering the button is not. The uniqueness
 * lives here rather than in a use case because two taps race, and the loser must lose
 * in the database.
 */
export async function up(sql) {
  await sql(`
    CREATE UNIQUE INDEX IF NOT EXISTS reports_reporter_open_idx
      ON public.reports (reporter_id, target_type, target_id)
      WHERE status IN ('open', 'reviewing') AND reporter_id IS NOT NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.reports_reporter_open_idx');
}
