/** One chat room per community, even when two members open it at the same moment. */

export async function up(sql) {
  await sql(`
    CREATE UNIQUE INDEX IF NOT EXISTS conversations_community_room_idx
      ON public.conversations (community_id)
      WHERE type = 'community'
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.conversations_community_room_idx');
}
