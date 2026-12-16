/** Bookmarks. Same shape as a like, different meaning: private, and listed back to you. */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.post_saves (
      post_id     UUID NOT NULL,
      user_id     UUID NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT post_saves_pkey PRIMARY KEY (post_id, user_id),
      CONSTRAINT post_saves_post_id_fkey FOREIGN KEY (post_id)
        REFERENCES public.posts (id) ON DELETE CASCADE,
      CONSTRAINT post_saves_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.post_saves');
}
