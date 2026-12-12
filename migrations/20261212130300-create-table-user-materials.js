/**
 * The filaments and resins a person prints with — the chips on the Filaments step.
 *
 * A join table rather than an array column, because the Home feed matches "fixes for
 * your filament" by joining on it, and an array would mean a GIN index and a less
 * obvious query for no gain.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.user_materials (
      user_id     UUID NOT NULL,
      material_id TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT user_materials_pkey PRIMARY KEY (user_id, material_id),
      CONSTRAINT user_materials_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT user_materials_material_id_fkey FOREIGN KEY (material_id)
        REFERENCES public.materials (id) ON DELETE RESTRICT
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.user_materials');
}
