/**
 * Who may see a post, and who has blocked whom, as SQL fragments.
 *
 * Every query that returns a post uses these, so "can this person see it" has one answer.
 * Each takes the *parameter* holding the viewer (`$3::UUID`), never a value, and a null
 * parameter means signed out.
 */

/**
 * - the author always sees their own post
 * - `public` from a public account: everyone
 * - `public` from a private account, and `followers`: people who follow the author
 * - `public` inside a community: that community's members too, whoever wrote it
 * - `private`: nobody but the author
 *
 * Expects the post as `p` and its author as `u`.
 */
export function postVisibleTo(viewer = null) {
  if (!viewer) return "(p.visibility = 'public' AND NOT u.is_private)";
  return `(
    p.author_id = ${viewer}
    OR (p.visibility = 'public' AND NOT u.is_private)
    OR (p.visibility <> 'private' AND EXISTS (
          SELECT 1 FROM public.follows vis_f
           WHERE vis_f.follower_id = ${viewer} AND vis_f.followee_id = p.author_id))
    OR (p.visibility = 'public' AND p.community_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.community_members vis_m
           WHERE vis_m.community_id = p.community_id AND vis_m.user_id = ${viewer}
             AND vis_m.status = 'active'))
  )`;
}

/** True when neither person has blocked the other. */
export function notBlocked(viewer, personColumn) {
  return `NOT EXISTS (
    SELECT 1 FROM public.user_blocks vis_b
     WHERE (vis_b.blocker_id = ${viewer} AND vis_b.blocked_id = ${personColumn})
        OR (vis_b.blocker_id = ${personColumn} AND vis_b.blocked_id = ${viewer}))`;
}

/** Moderators read what was reported to them, whatever its visibility. */
export function isStaff(viewer) {
  return `EXISTS (
    SELECT 1 FROM public.users vis_s
     WHERE vis_s.id = ${viewer} AND vis_s.role IN ('moderator', 'admin'))`;
}
