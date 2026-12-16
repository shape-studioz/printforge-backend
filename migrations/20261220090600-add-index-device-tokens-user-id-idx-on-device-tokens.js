/** The fan-out lookup: every live device of one person. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS device_tokens_user_id_idx
      ON public.device_tokens (user_id)
      WHERE failed_at IS NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.device_tokens_user_id_idx');
}
