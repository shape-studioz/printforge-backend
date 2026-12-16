/** "My communities", and the feed's membership lookup. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS community_members_user_id_idx
      ON public.community_members (user_id, created_at DESC)
      WHERE status = 'active'
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.community_members_user_id_idx');
}
