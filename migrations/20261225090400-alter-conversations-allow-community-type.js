/**
 * A third kind of conversation: a community's own chat room.
 *
 * Not a `group`, because anyone may open a group and name any community on it. Only the
 * server creates a `community` conversation, so there is exactly one per community and
 * nobody can stand in for it.
 */

export async function up(sql) {
  await sql('ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS conversations_type_check');
  await sql(`
    ALTER TABLE public.conversations
      ADD CONSTRAINT conversations_type_check CHECK (type IN ('direct', 'group', 'community'))
  `);
}

export async function down(sql) {
  await sql("DELETE FROM public.conversations WHERE type = 'community'");
  await sql('ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS conversations_type_check');
  await sql(`
    ALTER TABLE public.conversations
      ADD CONSTRAINT conversations_type_check CHECK (type IN ('direct', 'group'))
  `);
}
