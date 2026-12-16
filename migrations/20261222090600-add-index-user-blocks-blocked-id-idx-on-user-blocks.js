/**
 * The reverse direction.
 *
 * Blocking hides content both ways, so "who has blocked me" is asked as often as "who
 * have I blocked" — the primary key only answers the second.
 */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS user_blocks_blocked_id_idx
      ON public.user_blocks (blocked_id, created_at DESC)
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.user_blocks_blocked_id_idx');
}
