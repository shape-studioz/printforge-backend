/**
 * An answer to a question.
 *
 * Only a question gets answers; a showcase gets comments. That split is the product
 * working as intended — "how do I fix this" has a best reply worth badging, "look what
 * I made" does not.
 *
 * `vote_count` is denormalised from `answer_votes` for the same reason the post
 * counters are, and maintained in the same transaction as the vote.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.answers (
      id          UUID NOT NULL DEFAULT gen_random_uuid(),
      post_id     UUID NOT NULL,
      author_id   UUID NOT NULL,
      body        TEXT NOT NULL,
      vote_count  INTEGER NOT NULL DEFAULT 0,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      edited_at   TIMESTAMPTZ,
      deleted_at  TIMESTAMPTZ,
      CONSTRAINT answers_pkey PRIMARY KEY (id),
      CONSTRAINT answers_post_id_fkey FOREIGN KEY (post_id)
        REFERENCES public.posts (id) ON DELETE CASCADE,
      CONSTRAINT answers_author_id_fkey FOREIGN KEY (author_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT answers_body_check CHECK (char_length(body) BETWEEN 1 AND 20000)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.answers');
}
