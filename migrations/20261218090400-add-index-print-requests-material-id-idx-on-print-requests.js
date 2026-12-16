/** Makers filter the board by what they can actually print. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS print_requests_material_id_idx
      ON public.print_requests (material_id, created_at DESC)
      WHERE deleted_at IS NULL AND status = 'open'
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.print_requests_material_id_idx');
}
