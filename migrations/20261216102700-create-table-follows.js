/**
 * Who follows whom.
 *
 * Phase 5 rather than later because the personalised feed is defined by it: "posts from
 * people I follow, plus posts about machines I own". Without follows the Home feed is
 * just a global firehose, which is the thing the feed exists not to be.
 *
 * The CHECK stops self-follows at the database. It is the kind of rule that is trivially
 * enforced in a use case and trivially forgotten in the second code path that writes
 * the table.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.follows (
      follower_id  UUID NOT NULL,
      followee_id  UUID NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT follows_pkey PRIMARY KEY (follower_id, followee_id),
      CONSTRAINT follows_follower_id_fkey FOREIGN KEY (follower_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT follows_followee_id_fkey FOREIGN KEY (followee_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT follows_not_self_check CHECK (follower_id <> followee_id)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.follows');
}
