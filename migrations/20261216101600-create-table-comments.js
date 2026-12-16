/**
 * Comments, on a post or on an answer, optionally one level of reply.
 *
 * `parent_comment_id` allows a reply, but the API only ever renders two levels. Deep
 * threading looks free in a schema and is miserable on a phone: a 400-pixel-wide column
 * cannot indent six times, and every app that tried flattened it later.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.comments (
      id                UUID NOT NULL DEFAULT gen_random_uuid(),
      post_id           UUID NOT NULL,
      answer_id         UUID,
      parent_comment_id UUID,
      author_id         UUID NOT NULL,
      body              TEXT NOT NULL,
      like_count        INTEGER NOT NULL DEFAULT 0,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
      edited_at         TIMESTAMPTZ,
      deleted_at        TIMESTAMPTZ,
      CONSTRAINT comments_pkey PRIMARY KEY (id),
      CONSTRAINT comments_post_id_fkey FOREIGN KEY (post_id)
        REFERENCES public.posts (id) ON DELETE CASCADE,
      CONSTRAINT comments_answer_id_fkey FOREIGN KEY (answer_id)
        REFERENCES public.answers (id) ON DELETE CASCADE,
      CONSTRAINT comments_parent_comment_id_fkey FOREIGN KEY (parent_comment_id)
        REFERENCES public.comments (id) ON DELETE CASCADE,
      CONSTRAINT comments_author_id_fkey FOREIGN KEY (author_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT comments_body_check CHECK (char_length(body) BETWEEN 1 AND 4000),
      CONSTRAINT comments_like_count_check CHECK (like_count >= 0)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.comments');
}
