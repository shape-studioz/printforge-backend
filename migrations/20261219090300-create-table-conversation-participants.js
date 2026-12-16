/**
 * Who is in a conversation, and how far they have read.
 *
 * `last_read_message_id` lives here rather than in a `message_reads` table: the only
 * question anyone asks is "how many have I not seen", and a read marker per person per
 * conversation answers it in one row instead of one row per message per person.
 *
 * `left_at` is set rather than the row deleted, so the history a person was part of
 * stays attributable and a re-join does not resurrect unread counts from before.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.conversation_participants (
      conversation_id      UUID NOT NULL,
      user_id              UUID NOT NULL,
      role                 TEXT NOT NULL DEFAULT 'member',
      last_read_message_id UUID,
      last_read_at         TIMESTAMPTZ,
      muted                BOOLEAN NOT NULL DEFAULT false,
      created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
      left_at              TIMESTAMPTZ,
      CONSTRAINT conversation_participants_pkey PRIMARY KEY (conversation_id, user_id),
      CONSTRAINT conversation_participants_conversation_id_fkey FOREIGN KEY (conversation_id)
        REFERENCES public.conversations (id) ON DELETE CASCADE,
      CONSTRAINT conversation_participants_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT conversation_participants_role_check CHECK (role IN ('owner', 'member'))
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.conversation_participants');
}
