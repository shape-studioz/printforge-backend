/**
 * A moderator's queue of join requests.
 *
 * Partial on `pending`: the queue is a handful of rows in a table that will hold every
 * membership in the product, and indexing the other 99.9% would be paid for on every
 * join.
 */
export async function up(sql) {
  await sql(`
    CREATE INDEX IF NOT EXISTS community_members_pending_idx
      ON public.community_members (community_id, created_at)
      WHERE status = 'pending'
  `);
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS public.community_members_pending_idx');
}
