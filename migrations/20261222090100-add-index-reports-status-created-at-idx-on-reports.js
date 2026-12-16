/** The queue: oldest open report first, because that is the one waiting longest. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS reports_status_created_at_idx
      ON public.reports (status, created_at ASC, id ASC)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.reports_status_created_at_idx');
}
