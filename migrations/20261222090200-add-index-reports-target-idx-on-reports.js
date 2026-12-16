/**
 * "How many people have flagged this?"
 *
 * The count on a single piece of content is what separates one annoyed reader from a
 * genuine problem, and it is read on every row the moderator opens.
 */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS reports_target_idx
      ON public.reports (target_type, target_id, created_at DESC)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.reports_target_idx');
}
