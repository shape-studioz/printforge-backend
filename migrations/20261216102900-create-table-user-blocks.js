/**
 * Blocking, which hides content in **both** directions.
 *
 * The table lands in phase 5, with the endpoints that fill it arriving in phase 11,
 * because every listing query has to exclude blocked people from the very first one.
 * Retrofitting that clause later means auditing a dozen queries and finding the one
 * that was missed in production.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.user_blocks (
      blocker_id  UUID NOT NULL,
      blocked_id  UUID NOT NULL,
      reason      TEXT,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT user_blocks_pkey PRIMARY KEY (blocker_id, blocked_id),
      CONSTRAINT user_blocks_blocker_id_fkey FOREIGN KEY (blocker_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT user_blocks_blocked_id_fkey FOREIGN KEY (blocked_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT user_blocks_not_self_check CHECK (blocker_id <> blocked_id)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.user_blocks');
}
