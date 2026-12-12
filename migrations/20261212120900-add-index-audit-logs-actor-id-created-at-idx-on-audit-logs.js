/** "Everything this account did", newest first — the shape every investigation starts with. */

export async function up(sql) {
  await sql(
    'CREATE INDEX IF NOT EXISTS audit_logs_actor_id_created_at_idx ON public.audit_logs (actor_id ASC, created_at DESC)',
  );
}

export async function down(sql) {
  await sql('DROP INDEX IF EXISTS "audit_logs_actor_id_created_at_idx"');
}
