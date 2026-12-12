/** Loading a post loads its photos; deleting a post deletes them. Both read this way. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS media_assets_entity_type_entity_id_idx ON public.media_assets (entity_type ASC, entity_id ASC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "media_assets_entity_type_entity_id_idx"');
}
