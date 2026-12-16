/**
 * One row per client-side bubble.
 *
 * Unique and partial: a retry after a dropped response finds the row it already wrote
 * instead of writing a second one, and messages sent without a client id (the system
 * lines) are not constrained.
 */
export async function up(sql) {
  await sql(`
    CREATE UNIQUE INDEX IF NOT EXISTS messages_client_message_id_idx
      ON public.messages (conversation_id, client_message_id)
      WHERE client_message_id IS NOT NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.messages_client_message_id_idx');
}
