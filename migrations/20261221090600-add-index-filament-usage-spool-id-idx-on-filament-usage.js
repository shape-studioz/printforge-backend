/** One spool's history, newest first. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS filament_usage_spool_id_idx
      ON public.filament_usage (spool_id, created_at DESC, id DESC)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.filament_usage_spool_id_idx');
}
