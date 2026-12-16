/** Likes on comments. */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.comment_likes (
      comment_id  UUID NOT NULL,
      user_id     UUID NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT comment_likes_pkey PRIMARY KEY (comment_id, user_id),
      CONSTRAINT comment_likes_comment_id_fkey FOREIGN KEY (comment_id)
        REFERENCES public.comments (id) ON DELETE CASCADE,
      CONSTRAINT comment_likes_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.comment_likes');
}
