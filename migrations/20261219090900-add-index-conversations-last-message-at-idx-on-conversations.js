/** The conversation list: most recent activity first. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS conversations_last_message_at_idx
      ON public.conversations (last_message_at DESC NULLS LAST, id DESC)
      WHERE deleted_at IS NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.conversations_last_message_at_idx');
}
