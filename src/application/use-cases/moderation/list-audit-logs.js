/**
 * The audit trail, for an admin.
 *
 * Admin-only rather than moderator-visible: the trail records moderator actions, and a
 * record the recorded party can read selectively is not much of a record.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeListAuditLogs({ auditRepository }) {
  return withDomainErrors(async function listAuditLogs({ actorId = null, action = null, limit = 50 }) {
    const rows = await auditRepository.list({ actorId, action, limit });
    return rows.map((row) => ({
      id: row.id,
      actorId: row.actor_id,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      outcome: row.outcome,
      data: row.data ?? {},
      ip: row.ip ?? null,
      requestId: row.request_id ?? null,
      createdAt: row.created_at,
    }));
  });
}
