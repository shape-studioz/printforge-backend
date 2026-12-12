/**
 * Filaments and resins — `assets/materials.csv`.
 *
 * `is_abrasive` and `needs_enclosure` are the two flags the composer and the onboarding
 * chips actually branch on, so they are columns rather than tags.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.materials (
      id               TEXT NOT NULL,
      name             TEXT NOT NULL,
      technology       TEXT NOT NULL,
      category         TEXT NOT NULL DEFAULT 'standard',
      is_abrasive      BOOLEAN NOT NULL DEFAULT false,
      needs_enclosure  BOOLEAN NOT NULL DEFAULT false,
      sort_order       INTEGER NOT NULL DEFAULT 1000,
      is_active        BOOLEAN NOT NULL DEFAULT true,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT materials_pkey PRIMARY KEY (id),
      CONSTRAINT materials_technology_check CHECK (technology IN ('FFF', 'RESIN'))
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.materials');
}
