/**
 * `conversations.last_message_id` points into `messages`, which did not exist when the
 * conversation table was created — the third circular reference in this schema, and the
 * same resolution as the other two.
 */

export async function up(sql) {
  await sql(`
    ALTER TABLE public.conversations
      ADD CONSTRAINT conversations_last_message_id_fkey FOREIGN KEY (last_message_id)
        REFERENCES public.messages (id) ON DELETE SET NULL
  `);
}

export async function down(sql) {
  await sql('ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS conversations_last_message_id_fkey');
}
