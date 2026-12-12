/**
 * One row per catalog, bumped whenever that catalog is seeded or edited.
 *
 * It exists so the app can ask "has anything changed?" in one cheap request instead of
 * downloading 543 printers on every launch. `GET /v1/catalog/version` reads this table;
 * the list endpoints turn the same value into an ETag.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.catalog_versions (
      catalog     TEXT NOT NULL,
      version     BIGINT NOT NULL DEFAULT 1,
      row_count   INTEGER NOT NULL DEFAULT 0,
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT catalog_versions_pkey PRIMARY KEY (catalog),
      CONSTRAINT catalog_versions_catalog_check CHECK (catalog IN ('printers', 'materials', 'symptoms'))
    )
  `);

  await sql(`
    INSERT INTO public.catalog_versions (catalog, version, row_count)
    VALUES ('printers', 1, 0), ('materials', 1, 0), ('symptoms', 1, 0)
    ON CONFLICT (catalog) DO NOTHING
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.catalog_versions');
}
