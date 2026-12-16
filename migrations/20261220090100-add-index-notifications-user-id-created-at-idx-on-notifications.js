/** The feed itself: everything addressed to me, newest first. */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS notifications_user_id_created_at_idx
      ON public.notifications (user_id, created_at DESC, id DESC)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.notifications_user_id_created_at_idx');
}
