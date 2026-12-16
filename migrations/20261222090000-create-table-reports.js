/**
 * "This shouldn't be here."
 *
 * One table for every kind of target rather than one per content type: a moderator
 * works a single queue, and the queue is the product. The polymorphic `target_type` /
 * `target_id` pair carries no foreign key on purpose — a report has to outlive the
 * thing it is about, or deleting the post would erase the evidence that it was deleted
 * for a reason.
 *
 * The reporter is kept. Not to show anyone, but because the same account reporting
 * forty people in a minute is itself the thing a moderator needs to see.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.reports (
      id              UUID NOT NULL DEFAULT gen_random_uuid(),
      reporter_id     UUID,
      target_type     TEXT NOT NULL,
      target_id       UUID NOT NULL,
      target_owner_id UUID,
      reason          TEXT NOT NULL,
      details         TEXT NOT NULL DEFAULT '',
      status          TEXT NOT NULL DEFAULT 'open',
      resolution      TEXT,
      resolution_note TEXT NOT NULL DEFAULT '',
      handled_by      UUID,
      handled_at      TIMESTAMPTZ,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT reports_pkey PRIMARY KEY (id),
      -- The reporter may close their account; the report stays, anonymous.
      CONSTRAINT reports_reporter_id_fkey FOREIGN KEY (reporter_id)
        REFERENCES public.users (id) ON DELETE SET NULL,
      CONSTRAINT reports_target_owner_id_fkey FOREIGN KEY (target_owner_id)
        REFERENCES public.users (id) ON DELETE SET NULL,
      CONSTRAINT reports_handled_by_fkey FOREIGN KEY (handled_by)
        REFERENCES public.users (id) ON DELETE SET NULL,
      CONSTRAINT reports_target_type_check CHECK (
        target_type IN ('post', 'answer', 'comment', 'user', 'community', 'print_request', 'message')
      ),
      CONSTRAINT reports_reason_check CHECK (
        reason IN ('spam', 'harassment', 'hate', 'sexual', 'violence', 'self_harm',
                   'misinformation', 'off_topic', 'scam', 'impersonation', 'other')
      ),
      CONSTRAINT reports_status_check CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
      CONSTRAINT reports_resolution_check CHECK (
        resolution IS NULL OR resolution IN ('no_action', 'content_removed', 'user_warned', 'user_suspended')
      ),
      CONSTRAINT reports_details_check CHECK (char_length(details) <= 2000),
      CONSTRAINT reports_note_check CHECK (char_length(resolution_note) <= 2000),
      -- A closed report names who closed it and when, or the queue is unauditable.
      CONSTRAINT reports_handled_check CHECK (
        status IN ('open', 'reviewing') OR (handled_at IS NOT NULL AND resolution IS NOT NULL)
      )
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.reports');
}
