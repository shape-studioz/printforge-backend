/**
 * The audit trail.
 *
 * A port of its own rather than a utility, because an audit write must never fail the
 * action it describes — the adapter swallows and logs its own failures, and a use case
 * calls it without a try/catch.
 */
import { definePort } from './define-port.js';

export const AuditRepositoryPort = definePort('AuditRepository', ['record', 'list']);
