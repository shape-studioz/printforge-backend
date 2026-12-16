/**
 * Who is in a community, and in what capacity.
 *
 * The primary key is `(community_id, user_id)`: one membership per person per room,
 * enforced by the key rather than by a check in the code that someone will one day
 * forget. `status` carries `pending` so a request-to-join room needs no second table.
 *
 * A `banned` row is kept rather than deleted — removing it would let the banned person
 * re-join by tapping the button again, which is the whole thing a ban is for.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.community_members (
      community_id UUID NOT NULL,
      user_id      UUID NOT NULL,
      role         TEXT NOT NULL DEFAULT 'member',
      status       TEXT NOT NULL DEFAULT 'active',
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT community_members_pkey PRIMARY KEY (community_id, user_id),
      CONSTRAINT community_members_community_id_fkey FOREIGN KEY (community_id)
        REFERENCES public.communities (id) ON DELETE CASCADE,
      CONSTRAINT community_members_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT community_members_role_check CHECK (role IN ('owner', 'moderator', 'member')),
      CONSTRAINT community_members_status_check CHECK (status IN ('active', 'pending', 'banned'))
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.community_members');
}
