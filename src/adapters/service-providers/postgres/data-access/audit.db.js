/** The audit trail, as SQL. */
import { query, queryMany } from '../pool.js';

export function makeAuditDb({ many = queryMany, run = query } = {}) {
  return {
    async insert({ actorId, action, entityType, entityId, outcome, data, ip, userAgent, requestId }) {
      return run(
        `INSERT INTO public.audit_logs
           (actor_id, action, entity_type, entity_id, outcome, data, ip, user_agent, request_id)
         VALUES ($1, $2, $3, $4, $5, $6::JSONB, $7, $8, $9)`,
        [
          actorId ?? null,
          action,
          entityType ?? null,
          entityId === null || entityId === undefined ? null : String(entityId),
          outcome,
          JSON.stringify(data ?? {}),
          ip ?? null,
          userAgent ?? null,
          requestId ?? null,
        ],
      );
    },

    async list({ actorId = null, action = null, limit = 50 } = {}) {
      return many(
        `SELECT id, actor_id, action, entity_type, entity_id, outcome, data, ip, user_agent, request_id, created_at
           FROM public.audit_logs
          WHERE ($1::UUID IS NULL OR actor_id = $1)
            AND ($2::TEXT IS NULL OR action = $2)
          ORDER BY created_at DESC
          LIMIT $3`,
        [actorId, action, limit],
      );
    },
  };
}

export const auditDb = makeAuditDb();
