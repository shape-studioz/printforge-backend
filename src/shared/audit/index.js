/**
 * Writes one row to `audit_logs`.
 *
 * Audit writes must never fail the action they describe: a user is not told their
 * password change failed because the audit insert hit a constraint. A failure here is
 * logged loudly and swallowed.
 */
import { query } from '../../db/pool.js';
import { createLogger } from '../logger/index.js';

const log = createLogger('audit');

export const AuditAction = Object.freeze({
  LOGIN_SUCCEEDED: 'auth.login.succeeded',
  LOGIN_FAILED: 'auth.login.failed',
  REGISTERED: 'auth.registered',
  GOOGLE_SIGN_IN: 'auth.google.sign_in',
  TOKEN_REFRESHED: 'auth.token.refreshed',
  TOKEN_REUSE_DETECTED: 'auth.token.reuse_detected',
  LOGGED_OUT: 'auth.logout',
  LOGGED_OUT_ALL: 'auth.logout_all',
  PASSWORD_CHANGED: 'auth.password.changed',
  PASSWORD_RESET_REQUESTED: 'auth.password.reset_requested',
  PASSWORD_RESET_COMPLETED: 'auth.password.reset_completed',
  EMAIL_VERIFIED: 'auth.email.verified',
  ACCOUNT_DELETED: 'account.deleted',
  ACCOUNT_SUSPENDED: 'account.suspended',
  PROFILE_UPDATED: 'account.profile.updated',
});

/**
 * @param {object} event
 * @param {string} event.action      one of AuditAction
 * @param {string|null} [event.actorId]
 * @param {'success'|'failure'|'denied'} [event.outcome]
 */
export async function recordAudit({
  action,
  actorId = null,
  entityType = null,
  entityId = null,
  outcome = 'success',
  data = {},
  req = null,
}) {
  try {
    await query(
      `INSERT INTO public.audit_logs
         (actor_id, action, entity_type, entity_id, outcome, data, ip, user_agent, request_id)
       VALUES ($1, $2, $3, $4, $5, $6::JSONB, $7, $8, $9)`,
      [
        actorId,
        action,
        entityType,
        entityId === null ? null : String(entityId),
        outcome,
        JSON.stringify(scrub(data)),
        req?.ip ?? null,
        req?.get?.('user-agent') ?? null,
        req?.id ?? null,
      ],
    );
  } catch (err) {
    log.error({ err, action, actorId }, 'failed to write audit row');
  }
}

/** Belt and braces: the redaction list in the logger does not cover this JSONB column. */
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
