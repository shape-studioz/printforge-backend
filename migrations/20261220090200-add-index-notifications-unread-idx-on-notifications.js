/**
 * The badge, and the unread filter.
 *
 * Partial on `read_at IS NULL`: unread is a handful of rows in a table that grows
 * without bound, and indexing the read ones would be paid for on every notification
 * ever sent.
 */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS notifications_unread_idx
      ON public.notifications (user_id, created_at DESC)
      WHERE read_at IS NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.notifications_unread_idx');
}
