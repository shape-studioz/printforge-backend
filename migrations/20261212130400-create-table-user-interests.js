/**
 * What someone prints for: miniatures, functional parts, cosplay, and so on.
 *
 * `interest` is TEXT with a CHECK rather than a Postgres ENUM: adding a value to an enum
 * type is a migration that locks the type, while adding one to a CHECK is a cheap
 * constraint swap. The list will grow.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.user_interests (
      user_id    UUID NOT NULL,
      interest   TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT user_interests_pkey PRIMARY KEY (user_id, interest),
      CONSTRAINT user_interests_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT user_interests_interest_check CHECK (interest IN (
        'functional_parts', 'miniatures', 'cosplay', 'engineering', 'art', 'prototyping',
        'rc', 'terrain', 'tabletop', 'home_and_garden', 'tools_and_jigs', 'education'
      ))
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.user_interests');
}
