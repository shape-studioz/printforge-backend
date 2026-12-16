/**
 * The constraint that could not exist until both tables did.
 *
 * `posts.accepted_answer_id` points at `answers`, and `answers.post_id` points back at
 * `posts` — a cycle, so one side has to be added afterwards. Doing it here rather than
 * leaving the column unconstrained matters: without the foreign key, deleting an answer
 * leaves a question badged "solved" by a row that no longer exists.
 *
 * `ON DELETE SET NULL` is the right behaviour — the thread reverts to open rather than
 * disappearing with its answer.
 */

export async function up(sql) {
  await sql(`
    ALTER TABLE public.posts
      ADD CONSTRAINT posts_accepted_answer_id_fkey
      FOREIGN KEY (accepted_answer_id) REFERENCES public.answers (id) ON DELETE SET NULL
  `);
}

export async function down(sql) {
  await sql('ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_accepted_answer_id_fkey');
}
