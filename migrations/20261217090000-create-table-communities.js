/**
 * Communities: a named room with its own feed.
 *
 * `slug` is the addressable name and is unique, lowercased and immutable once taken —
 * links into a community are shared in chat and in the app's deep links, and a slug
 * that can be renamed is a link that dies.
 *
 * `visibility` is `public` or `private`. A private community's *existence* is still
 * public (you can find it and ask to join); only its posts are hidden. A room nobody
 * can discover is a room nobody joins, and the product needs joining to work.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.communities (
      id            UUID NOT NULL DEFAULT gen_random_uuid(),
      slug          TEXT NOT NULL,
      name          TEXT NOT NULL,
      description   TEXT NOT NULL DEFAULT '',
      visibility    TEXT NOT NULL DEFAULT 'public',
      join_policy   TEXT NOT NULL DEFAULT 'open',
      tech          TEXT,
      printer_id    TEXT,
      tags          TEXT[] NOT NULL DEFAULT '{}',
      rules         TEXT[] NOT NULL DEFAULT '{}',
      avatar_url    TEXT,
      banner_url    TEXT,
      created_by    UUID NOT NULL,
      member_count  INTEGER NOT NULL DEFAULT 0,
      post_count    INTEGER NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
      deleted_at    TIMESTAMPTZ,
      search_tsv    TSVECTOR GENERATED ALWAYS AS (
                      setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
                      setweight(to_tsvector('english', coalesce(description, '')), 'B')
                    ) STORED,
      CONSTRAINT communities_pkey PRIMARY KEY (id),
      CONSTRAINT communities_slug_key UNIQUE (slug),
      CONSTRAINT communities_created_by_fkey FOREIGN KEY (created_by)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT communities_printer_id_fkey FOREIGN KEY (printer_id)
        REFERENCES public.printer_models (id) ON DELETE SET NULL,
      CONSTRAINT communities_slug_check CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
      CONSTRAINT communities_name_check CHECK (char_length(name) BETWEEN 3 AND 80),
      CONSTRAINT communities_description_check CHECK (char_length(description) <= 2000),
      CONSTRAINT communities_visibility_check CHECK (visibility IN ('public', 'private')),
      CONSTRAINT communities_join_policy_check CHECK (join_policy IN ('open', 'request')),
      CONSTRAINT communities_counts_check CHECK (member_count >= 0 AND post_count >= 0)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.communities');
}
