/**
 * The notification feed.
 *
 * `actor_id` is who did the thing, `user_id` is who hears about it. They are separate
 * because the most common query is "everything addressed to me" and the second most
 * common is "and who did it" — one index, one join, no subquery.
 *
 * `group_key` is how fifty likes become one line. Rather than writing fifty rows and
 * collapsing them at read time, a notification with the same key as a recent unread one
 * is merged into it: the counter goes up, the timestamp moves, the row stays one. That
 * decision is made in the use case, which is why the column is a plain TEXT rather than
 * anything clever.
 *
 * `data` holds what the client needs to route the tap — ids, a title, a thumbnail — so
 * rendering the list never needs a second call per row.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.notifications (
      id          UUID NOT NULL DEFAULT gen_random_uuid(),
      user_id     UUID NOT NULL,
      actor_id    UUID,
      type        TEXT NOT NULL,
      entity_type TEXT,
      entity_id   UUID,
      group_key   TEXT,
      title       TEXT NOT NULL DEFAULT '',
      body        TEXT NOT NULL DEFAULT '',
      data        JSONB,
      actor_count INTEGER NOT NULL DEFAULT 1,
      read_at     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT notifications_pkey PRIMARY KEY (id),
      CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT notifications_actor_id_fkey FOREIGN KEY (actor_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT notifications_title_check CHECK (char_length(title) <= 200),
      CONSTRAINT notifications_body_check CHECK (char_length(body) <= 500),
      CONSTRAINT notifications_actor_count_check CHECK (actor_count >= 1),
      -- Nobody is notified about their own doing. Enforced here as well as in the use
      -- case, because a single missed check means an app that buzzes at you for liking
      -- your own post.
      CONSTRAINT notifications_not_self_check CHECK (actor_id IS NULL OR actor_id <> user_id)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.notifications');
}
