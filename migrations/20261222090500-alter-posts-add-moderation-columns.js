/**
 * Content taken down by a moderator, told apart from content its author deleted.
 *
 * Both are `deleted_at`, because every read in the product already excludes that and
 * retrofitting a second flag into a dozen queries is how one gets missed. What is added
 * is who did it and why — so "my post vanished" has an answer, and so a removal can be
 * undone when the report turns out to be wrong.
 */

const TABLES = ['posts', 'answers', 'comments'];

export async function up(sql) {
  for (const table of TABLES) {
    await sql(`
      ALTER TABLE public.${table}
        ADD COLUMN IF NOT EXISTS removed_by     UUID,
        ADD COLUMN IF NOT EXISTS removed_reason TEXT
    `);
    await sql(`ALTER TABLE public.${table} DROP CONSTRAINT IF EXISTS ${table}_removed_by_fkey`);
    await sql(`
      ALTER TABLE public.${table}
        ADD CONSTRAINT ${table}_removed_by_fkey FOREIGN KEY (removed_by)
          REFERENCES public.users (id) ON DELETE SET NULL
    `);
  }
}

export async function down(sql) {
  for (const table of TABLES) {
    await sql(`
      ALTER TABLE public.${table}
        DROP CONSTRAINT IF EXISTS ${table}_removed_by_fkey,
        DROP COLUMN IF EXISTS removed_by,
        DROP COLUMN IF EXISTS removed_reason
    `);
  }
}
