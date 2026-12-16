/**
 * View counting, deduplicated per person per day.
 *
 * `viewed_on` is a DATE, not a timestamp, and it is part of the primary key — so the
 * second view today is a conflict that does nothing, and tomorrow's counts again.
 * Storing every view instead would make this the largest table in the product within a
 * month, to answer a question nobody asks at that resolution.
 *
 * Anonymous views are not counted. There is no honest way to dedupe them without
 * fingerprinting the reader, and an inflated number is worse than a missing one.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.post_views (
      post_id     UUID NOT NULL,
      user_id     UUID NOT NULL,
      viewed_on   DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT post_views_pkey PRIMARY KEY (post_id, user_id, viewed_on),
      CONSTRAINT post_views_post_id_fkey FOREIGN KEY (post_id)
        REFERENCES public.posts (id) ON DELETE CASCADE,
      CONSTRAINT post_views_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.post_views');
}
