/**
 * One row per person per answer, so a vote can be changed and withdrawn rather than
 * only cast.
 *
 * The primary key is the pair, which is what makes "vote twice" impossible at the
 * database rather than at the use case — the race between two taps on a slow network
 * is real, and a UNIQUE constraint is the only thing that actually settles it.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.answer_votes (
      answer_id   UUID NOT NULL,
      user_id     UUID NOT NULL,
      value       SMALLINT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT answer_votes_pkey PRIMARY KEY (answer_id, user_id),
      CONSTRAINT answer_votes_answer_id_fkey FOREIGN KEY (answer_id)
        REFERENCES public.answers (id) ON DELETE CASCADE,
      CONSTRAINT answer_votes_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT answer_votes_value_check CHECK (value IN (-1, 1))
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.answer_votes');
}
