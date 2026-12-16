/** A profile's "Answers" tab, and `/me/activity?filter=answers`. */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS answers_author_id_created_at_idx
       ON public.answers (author_id ASC, created_at DESC, id DESC)
     WHERE deleted_at IS NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "answers_author_id_created_at_idx"');
}
