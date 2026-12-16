/** "Who follows this person" — the followers list, and the fan-out for notifications. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS follows_followee_id_created_at_idx ON public.follows (followee_id ASC, created_at DESC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "follows_followee_id_created_at_idx"');
}
