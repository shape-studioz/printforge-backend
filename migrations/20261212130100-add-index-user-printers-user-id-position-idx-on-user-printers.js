/** The profile and the composer both read "my machines" in the order they were added. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS user_printers_user_id_position_idx ON public.user_printers (user_id ASC, position ASC, created_at ASC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "user_printers_user_id_position_idx"');
}
