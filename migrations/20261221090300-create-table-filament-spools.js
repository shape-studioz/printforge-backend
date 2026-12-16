/**
 * A spool on the shelf.
 *
 * `remaining_grams` is kept on the row rather than derived from the usage rows every
 * time. The number is read on every screen that mentions filament and written only when
 * something is used; deriving it would make the cheapest read the most expensive one.
 * Every write that moves it goes through the same use case, in the same transaction as
 * the usage row — which is the only way a denormalised counter stays honest.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.filament_spools (
      id              UUID NOT NULL DEFAULT gen_random_uuid(),
      user_id         UUID NOT NULL,
      material_id     TEXT,
      brand           TEXT,
      color_name      TEXT,
      color_hex       TEXT,
      diameter_mm     NUMERIC(4, 2) NOT NULL DEFAULT 1.75,
      total_grams     NUMERIC(10, 2) NOT NULL,
      remaining_grams NUMERIC(10, 2) NOT NULL,
      cost_cents      INTEGER,
      currency        TEXT NOT NULL DEFAULT 'USD',
      purchased_at    DATE,
      opened_at       DATE,
      finished_at     TIMESTAMPTZ,
      notes           TEXT NOT NULL DEFAULT '',
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      deleted_at      TIMESTAMPTZ,
      CONSTRAINT filament_spools_pkey PRIMARY KEY (id),
      CONSTRAINT filament_spools_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT filament_spools_material_id_fkey FOREIGN KEY (material_id)
        REFERENCES public.materials (id) ON DELETE SET NULL,
      CONSTRAINT filament_spools_total_check CHECK (total_grams > 0 AND total_grams <= 100000),
      CONSTRAINT filament_spools_remaining_check CHECK (remaining_grams >= 0 AND remaining_grams <= total_grams),
      CONSTRAINT filament_spools_cost_check CHECK (cost_cents IS NULL OR cost_cents >= 0),
      CONSTRAINT filament_spools_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
      CONSTRAINT filament_spools_color_hex_check CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9A-Fa-f]{6}$'),
      CONSTRAINT filament_spools_notes_check CHECK (char_length(notes) <= 2000)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.filament_spools');
}
