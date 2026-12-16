/**
 * A conversation: direct, or a group.
 *
 * `direct_key` is the deduplication. A one-to-one conversation is identified by its two
 * participant ids, sorted and joined — so "message Alice" twice opens the same thread
 * rather than a second one, which is the bug every chat feature ships first and then
 * cannot migrate away from.
 *
 * `last_message_at` is denormalised onto the row. The list screen orders by it, and
 * ordering a conversation list by a subquery over messages is the query that gets slow
 * first and is noticed last.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.conversations (
      id                UUID NOT NULL DEFAULT gen_random_uuid(),
      type              TEXT NOT NULL DEFAULT 'direct',
      title             TEXT,
      direct_key        TEXT,
      community_id      UUID,
      print_request_id  UUID,
      created_by        UUID NOT NULL,
      last_message_at   TIMESTAMPTZ,
      last_message_id   UUID,
      message_count     INTEGER NOT NULL DEFAULT 0,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
      deleted_at        TIMESTAMPTZ,
      CONSTRAINT conversations_pkey PRIMARY KEY (id),
      CONSTRAINT conversations_created_by_fkey FOREIGN KEY (created_by)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT conversations_community_id_fkey FOREIGN KEY (community_id)
        REFERENCES public.communities (id) ON DELETE CASCADE,
      CONSTRAINT conversations_print_request_id_fkey FOREIGN KEY (print_request_id)
        REFERENCES public.print_requests (id) ON DELETE SET NULL,
      CONSTRAINT conversations_type_check CHECK (type IN ('direct', 'group')),
      CONSTRAINT conversations_title_check CHECK (title IS NULL OR char_length(title) BETWEEN 1 AND 120),
      CONSTRAINT conversations_message_count_check CHECK (message_count >= 0),
      -- A direct conversation has a key; a group does not. The uniqueness of that key
      -- is what makes "message this person" idempotent.
      CONSTRAINT conversations_direct_key_check CHECK ((type = 'direct') = (direct_key IS NOT NULL))
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.conversations');
}
