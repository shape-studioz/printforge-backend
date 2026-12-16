/**
 * `AuditRepositoryPort`, backed by Postgres.
 *
 * An audit write must never fail the action it describes: a person is not told their
 * password change failed because the audit insert hit a constraint. A failure here is
 * logged loudly and swallowed — which is exactly why this is an adapter decision and
 * not something each use case wraps in its own try/catch.
 */
import { AuditRepositoryPort } from '../../../../application/repositories/audit.repository.js';
import { auditDb } from '../data-access/audit.db.js';
import { createLogger } from '../../../../infrastructure/logger/index.js';
import { AuditOutcome } from '../../../../application/common/audit/audit-action.js';

const log = createLogger('audit');

/** Belt and braces: the logger's redaction list does not cover this JSONB column. */
const SECRET_KEYS = new Set([
  'password',
  'newPassword',
  'currentPassword',
  'passwordHash',
  'token',
  'idToken',
  'refreshToken',
  'accessToken',
  'tokenHash',
]);

function scrub(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(scrub);
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    out[key] = SECRET_KEYS.has(key) ? '[redacted]' : scrub(val);
  }
  return out;
}

export function makePostgresAuditRepository({ db = auditDb } = {}) {
  const repository = {
    async record({
      action,
      actorId = null,
      entityType = null,
      entityId = null,
      outcome = AuditOutcome.SUCCESS,
      data = {},
      context = {},
    }) {
      try {
        await db.insert({
          actorId,
          action,
          entityType,
          entityId,
          outcome,
          data: scrub(data),
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          requestId: context.requestId ?? null,
        });
      } catch (err) {
        log.error({ err, action, actorId }, 'failed to write audit row');
      }
    },

    async list(filter) {
      return db.list(filter);
    },
  };

  return AuditRepositoryPort.assertImplements(repository);
}
