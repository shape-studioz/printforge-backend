/**
 * Asking to follow a private account.
 *
 * A table of its own rather than a status on `follows`: every existing query reads a row
 * in `follows` as "is following", and a pending row there would grant access in whichever
 * query forgot to check. A request is deleted when it is answered, either way.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.follow_requests (
      requester_id  UUID NOT NULL,
      target_id     UUID NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT follow_requests_pkey PRIMARY KEY (requester_id, target_id),
      CONSTRAINT follow_requests_requester_id_fkey FOREIGN KEY (requester_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT follow_requests_target_id_fkey FOREIGN KEY (target_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT follow_requests_not_self_check CHECK (requester_id <> target_id)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.follow_requests');
}
