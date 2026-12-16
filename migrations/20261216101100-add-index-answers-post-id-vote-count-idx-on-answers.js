/** A question's answers, best first — the default sort on the thread screen. */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS answers_post_id_vote_count_idx
       ON public.answers (post_id ASC, vote_count DESC, created_at ASC)
     WHERE deleted_at IS NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "answers_post_id_vote_count_idx"');
}
