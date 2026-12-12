/** "Every failed sign-in in the last hour" — the shape alerting reads. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS audit_logs_action_created_at_idx ON public.audit_logs (action ASC, created_at DESC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "audit_logs_action_created_at_idx"');
}
