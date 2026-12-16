/**
 * Who liked what.
 *
 * The pair is the primary key, so liking twice is impossible at the database. The
 * alternative — checking first, then inserting — loses the race every time two taps
 * arrive together, and a like counter that drifts upward is the classic symptom.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.post_likes (
      post_id     UUID NOT NULL,
      user_id     UUID NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT post_likes_pkey PRIMARY KEY (post_id, user_id),
      CONSTRAINT post_likes_post_id_fkey FOREIGN KEY (post_id)
        REFERENCES public.posts (id) ON DELETE CASCADE,
      CONSTRAINT post_likes_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.post_likes');
}
