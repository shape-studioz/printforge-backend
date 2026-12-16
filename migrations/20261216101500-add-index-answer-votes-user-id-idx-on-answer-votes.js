/** "Did I already vote on this?" — the viewer state on every answer in a thread. */

export async function up(sql) {
  await sql('CREATE INDEX IF NOT EXISTS answer_votes_user_id_idx ON public.answer_votes (user_id ASC)');
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "answer_votes_user_id_idx"');
}
