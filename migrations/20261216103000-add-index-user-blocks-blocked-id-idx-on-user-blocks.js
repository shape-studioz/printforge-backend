/**
 * The reverse direction.
 *
 * The primary key serves "who have I blocked"; this serves "who has blocked me", which
 * is the half that runs on every feed query.
 */

export async function up(sql) {
  await sql('CREATE INDEX IF NOT EXISTS user_blocks_blocked_id_idx ON public.user_blocks (blocked_id ASC)');
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "user_blocks_blocked_id_idx"');
}
