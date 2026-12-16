/**
 * "Already solved" — the composer's live hint, and Explore's Fixes tab.
 *
 * Both ask the same question: which solved questions share this symptom? Without this
 * index that hint runs on every keystroke against a sequential scan.
 */

export async function up(sql) {
  await sql(
    `CREATE INDEX IF NOT EXISTS posts_symptom_id_status_idx
       ON public.posts (symptom_id ASC, status ASC, created_at DESC)
     WHERE deleted_at IS NULL AND symptom_id IS NOT NULL`,
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "posts_symptom_id_status_idx"');
}
