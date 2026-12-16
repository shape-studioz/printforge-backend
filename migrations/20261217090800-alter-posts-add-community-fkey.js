/**
 * `posts.community_id` was written in phase 5, before `communities` existed, so it
 * carried no foreign key. It gets one now.
 *
 * `ON DELETE SET NULL`: deleting a room must not delete the posts people wrote in it.
 * They return to the global feed, which is where they would have gone had the author
 * not picked a community.
 */

export async function up(sql) {
  await sql(`
    ALTER TABLE public.posts
      ADD CONSTRAINT posts_community_id_fkey FOREIGN KEY (community_id)
        REFERENCES public.communities (id) ON DELETE SET NULL
  `);
}

export async function down(sql) {
  await sql('ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_community_id_fkey');
}
