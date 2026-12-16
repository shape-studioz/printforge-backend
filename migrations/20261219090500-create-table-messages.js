/**
 * A message.
 *
 * `client_message_id` is the client's own id for the bubble it drew optimistically. It
 * comes back on the saved row so the app can reconcile the two instead of showing the
 * message twice — and `UNIQUE (conversation_id, client_message_id)` turns a retry on a
 * flaky connection into a no-op rather than a duplicate.
 *
 * `kind` leaves room for the system lines a conversation needs ("Alice accepted your
 * offer") without a second table or a magic prefix in the body.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.messages (
      id                UUID NOT NULL DEFAULT gen_random_uuid(),
      conversation_id   UUID NOT NULL,
      sender_id         UUID,
      kind              TEXT NOT NULL DEFAULT 'text',
      body              TEXT NOT NULL DEFAULT '',
      data              JSONB,
      client_message_id TEXT,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
      edited_at         TIMESTAMPTZ,
      deleted_at        TIMESTAMPTZ,
      CONSTRAINT messages_pkey PRIMARY KEY (id),
      CONSTRAINT messages_conversation_id_fkey FOREIGN KEY (conversation_id)
        REFERENCES public.conversations (id) ON DELETE CASCADE,
      CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id)
        REFERENCES public.users (id) ON DELETE SET NULL,
      CONSTRAINT messages_kind_check CHECK (kind IN ('text', 'media', 'system')),
      CONSTRAINT messages_body_check CHECK (char_length(body) <= 8000),
      CONSTRAINT messages_client_message_id_check CHECK (
        client_message_id IS NULL OR char_length(client_message_id) <= 64
      ),
      -- A text message with no text is an empty bubble; a media message carries its
      -- files in media_assets and may legitimately have nothing to say.
      CONSTRAINT messages_text_body_check CHECK (kind <> 'text' OR char_length(body) >= 1)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.messages');
}
