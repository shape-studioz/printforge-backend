/**
 * The lookup that collapses "fifty people liked your print" into one line.
 *
 * Partial on unread, because a notification already read is a historical fact and must
 * not be reopened by a fifty-first like.
 */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS notifications_group_key_idx
      ON public.notifications (user_id, group_key, created_at DESC)
      WHERE read_at IS NULL AND group_key IS NOT NULL
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.notifications_group_key_idx');
}
