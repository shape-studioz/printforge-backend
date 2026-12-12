/** "My uploads", and the per-user quota check before a new URL is minted. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS media_assets_owner_id_created_at_idx ON public.media_assets (owner_id ASC, created_at DESC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "media_assets_owner_id_created_at_idx"');
}
