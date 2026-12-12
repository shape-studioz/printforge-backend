/**
 * The audit trail: who did what, to what, from where.
 *
 * Separate from the pino stream on purpose. Application logs are for debugging and get
 * rotated away; this table answers "when was this account's password changed and from
 * which IP" months later, and it is queryable with SQL rather than grep.
 *
 * Only security- and moderation-relevant events go here — sign-ins, password changes,
 * role changes, suspensions, content removals. Not page views.
 */

export async function up(sql) {
  await sql(`
    CREATE TABLE IF NOT EXISTS public.audit_logs (
      id          UUID NOT NULL DEFAULT gen_random_uuid(),
      actor_id    UUID,
      action      TEXT NOT NULL,
      entity_type TEXT,
      entity_id   TEXT,
      outcome     TEXT NOT NULL DEFAULT 'success',
      data        JSONB NOT NULL DEFAULT '{}'::JSONB,
      ip          INET,
      user_agent  TEXT,
      request_id  TEXT,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT audit_logs_pkey PRIMARY KEY (id),
      CONSTRAINT audit_logs_outcome_check CHECK (outcome IN ('success', 'failure', 'denied')),
      -- actor_id is NOT a foreign key on purpose: a failed sign-in has no actor yet, and
      -- the trail must outlive the account it describes.
      CONSTRAINT audit_logs_action_check CHECK (length(action) BETWEEN 1 AND 100)
    )
  `);
}

export async function down(sql) {
  await sql('DROP TABLE IF EXISTS public.audit_logs');
}
