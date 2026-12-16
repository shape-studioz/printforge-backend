/**
 * A post is both halves of the app's content: a **question** ("my prints are warping")
 * and a **showcase** ("look what I made"). One table, discriminated by `type`.
 *
 * Two tables would duplicate every like, save, comment, media attachment and feed query
 * for no gain — the two kinds differ in which optional columns they fill, not in what
 * can be done to them.
 *
 * The counters (`like_count`, `answer_count`, …) are denormalised on purpose. The feed
 * is the hottest query in the product and it renders every count; a COUNT(*) subquery
 * per row per card is how a feed goes quadratic. They are maintained in the same
 * transaction as the row they count, never by a trigger, so the write that changes them
 * is the write you can read.
 *
 * `search_tsv` is generated, not maintained: Postgres recomputes it on every write, so
 * it cannot drift from the title and body the way a trigger-maintained column does.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.posts (
      id                 UUID NOT NULL DEFAULT gen_random_uuid(),
      author_id          UUID NOT NULL,
      community_id       UUID,
      type               TEXT NOT NULL,
      title              TEXT NOT NULL,
      body               TEXT NOT NULL DEFAULT '',

      -- What the post is about. All optional: a showcase needs none of them, a question
      -- is far more useful with them, and the composer asks for them in that spirit.
      printer_id         TEXT,
      symptom_id         TEXT,
      material_id        TEXT,
      print_context      JSONB NOT NULL DEFAULT '{}'::JSONB,
      tags               TEXT[] NOT NULL DEFAULT '{}',
      tried              TEXT[] NOT NULL DEFAULT '{}',

      status             TEXT NOT NULL DEFAULT 'open',
      accepted_answer_id UUID,

      like_count         INTEGER NOT NULL DEFAULT 0,
      answer_count       INTEGER NOT NULL DEFAULT 0,
      comment_count      INTEGER NOT NULL DEFAULT 0,
      save_count         INTEGER NOT NULL DEFAULT 0,
      view_count         INTEGER NOT NULL DEFAULT 0,

      search_tsv         TSVECTOR GENERATED ALWAYS AS (
                           setweight(to_tsvector('english', COALESCE(title, '')), 'A') ||
                           setweight(to_tsvector('english', COALESCE(body, '')), 'B')
                         ) STORED,

      created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
      edited_at          TIMESTAMPTZ,
      deleted_at         TIMESTAMPTZ,

      CONSTRAINT posts_pkey PRIMARY KEY (id),
      CONSTRAINT posts_author_id_fkey FOREIGN KEY (author_id)
        REFERENCES public.users (id) ON DELETE CASCADE,
      CONSTRAINT posts_printer_id_fkey FOREIGN KEY (printer_id)
        REFERENCES public.printer_models (id) ON DELETE SET NULL,
      CONSTRAINT posts_material_id_fkey FOREIGN KEY (material_id)
        REFERENCES public.materials (id) ON DELETE SET NULL,
      CONSTRAINT posts_symptom_id_fkey FOREIGN KEY (symptom_id)
        REFERENCES public.symptoms (id) ON DELETE SET NULL,
      CONSTRAINT posts_type_check CHECK (type IN ('question', 'showcase')),
      CONSTRAINT posts_status_check CHECK (status IN ('open', 'solved')),
      CONSTRAINT posts_title_check CHECK (char_length(title) BETWEEN 1 AND 200),
      CONSTRAINT posts_body_check CHECK (char_length(body) <= 20000),
      CONSTRAINT posts_tags_check CHECK (cardinality(tags) <= 8),
      -- Only a question can be solved. A solved showcase is a bug in the caller, and a
      -- constraint is cheaper than finding out from a confused user.
      CONSTRAINT posts_solved_check CHECK (status = 'open' OR type = 'question'),
      CONSTRAINT posts_counts_check CHECK (
        like_count >= 0 AND answer_count >= 0 AND comment_count >= 0
        AND save_count >= 0 AND view_count >= 0
      )
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.posts');
}
