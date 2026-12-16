/** "Problems with my machine" — the Home strip filtered to what the person owns. */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS posts_printer_id_created_at_idx
       ON public.posts (printer_id ASC, created_at DESC)
     WHERE deleted_at IS NULL AND printer_id IS NOT NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "posts_printer_id_created_at_idx"');
}
