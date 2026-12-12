/**
 * The problem taxonomy — `assets/problem_taxonomy.csv`.
 *
 * `group_name`, not `group`: GROUP is reserved in SQL and every query would need quoting.
 * These ids are referenced by `posts.symptom_id` and are the spine of the Fixes tab, so
 * rows are retired with `is_active = false` rather than deleted.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.symptoms (
      id          TEXT NOT NULL,
      group_name  TEXT NOT NULL,
      label       TEXT NOT NULL,
      technology  TEXT NOT NULL,
      sort_order  INTEGER NOT NULL DEFAULT 1000,
      is_active   BOOLEAN NOT NULL DEFAULT true,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT symptoms_pkey PRIMARY KEY (id),
      CONSTRAINT symptoms_technology_check CHECK (technology IN ('FFF', 'RESIN'))
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.symptoms');
}
