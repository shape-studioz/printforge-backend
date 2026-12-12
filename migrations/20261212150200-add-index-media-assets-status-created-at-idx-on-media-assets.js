/**
 * The sweeper reads exactly this: pending rows older than a day. A partial index would
 * be smaller, but status moves between all three values and a plain btree keeps the
 * "committed but unattached" sweep on the same index.
 */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS media_assets_status_created_at_idx ON public.media_assets (status ASC, created_at ASC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "media_assets_status_created_at_idx"');
}
