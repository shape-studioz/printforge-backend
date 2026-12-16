/**
 * A conversation, read backwards.
 *
 * `(conversation_id, created_at DESC, id DESC)` is exactly the keyset the history
 * query walks, newest first, so scrolling up is an index range and never a sort.
 */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS messages_conversation_id_created_at_idx
      ON public.messages (conversation_id, created_at DESC, id DESC)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.messages_conversation_id_created_at_idx');
}
