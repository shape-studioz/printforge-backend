/**
 * Who a post is for: everyone, the author's followers, or only the author.
 *
 * Existing posts are `public`, which is what they were published as. An author's private
 * account narrows `public` further at read time; see `data-access/visibility.js`.
 */

export async function up(sql) {
  await sql("ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public'");
  await sql('ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_visibility_check');
  await sql(`
    ALTER TABLE public.posts
      ADD CONSTRAINT posts_visibility_check CHECK (visibility IN ('public', 'followers', 'private'))
  `);
}

export async function down(sql) {
  await sql('ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_visibility_check');
  await sql('ALTER TABLE public.posts DROP COLUMN IF EXISTS visibility');
}
