/** "My conversations", ordered by the conversation's own activity. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS conversation_participants_user_id_idx
      ON public.conversation_participants (user_id, conversation_id)
      WHERE left_at IS NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.conversation_participants_user_id_idx');
}
