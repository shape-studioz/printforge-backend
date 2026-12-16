/** Comments hanging off one answer. */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS comments_answer_id_created_at_idx
       ON public.comments (answer_id ASC, created_at ASC)
     WHERE deleted_at IS NULL AND answer_id IS NOT NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "comments_answer_id_created_at_idx"');
}
