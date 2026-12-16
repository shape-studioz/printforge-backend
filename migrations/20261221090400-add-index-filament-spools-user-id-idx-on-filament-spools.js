/** The shelf: open spools first, then by what is left. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS filament_spools_user_id_idx
      ON public.filament_spools (user_id, created_at DESC, id DESC)
      WHERE deleted_at IS NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.filament_spools_user_id_idx');
}
