/** The approval queue: everyone waiting on one person, newest first. */

export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS follow_requests_target_id_created_at_idx
      ON public.follow_requests (target_id, created_at DESC)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.follow_requests_target_id_created_at_idx');
}
