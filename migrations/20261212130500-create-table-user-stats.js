/**
 * Denormalised counters, one row per user.
 *
 * The profile header shows five numbers at once and the feed shows an author's answer
 * count on every card. Computing those with COUNT(*) per card is how a feed query turns
 * into a dozen sequential scans; they are maintained by the services that change them,
 * inside the same transaction as the change.
 *
 * The row is created with the user, so every read is a plain join with no COALESCE
 * and no "missing row" branch.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.user_stats (
      user_id         UUID NOT NULL,
      questions       INTEGER NOT NULL DEFAULT 0,
      answers         INTEGER NOT NULL DEFAULT 0,
      showcases       INTEGER NOT NULL DEFAULT 0,
      accepted        INTEGER NOT NULL DEFAULT 0,
      prints          INTEGER NOT NULL DEFAULT 0,
      followers       INTEGER NOT NULL DEFAULT 0,
      following       INTEGER NOT NULL DEFAULT 0,
      reputation      INTEGER NOT NULL DEFAULT 0,
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT user_stats_pkey PRIMARY KEY (user_id),
      CONSTRAINT user_stats_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      -- A counter that has gone negative is a bug in whichever service decremented it;
      -- failing the write is better than serving "-1 answers" forever.
      CONSTRAINT user_stats_non_negative_check CHECK (
        questions >= 0 AND answers >= 0 AND showcases >= 0 AND accepted >= 0
        AND prints >= 0 AND followers >= 0 AND following >= 0
      )
    )
  `);

  // Backfill for accounts created before this table existed.
  await sql(`
    INSERT INTO public.user_stats (user_id)
    SELECT id FROM public.users
    ON CONFLICT (user_id) DO NOTHING
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.user_stats');
}
