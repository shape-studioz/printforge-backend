/**
 * "Do all of this, or none of it."
 *
 * A use case that writes two rows which must both land — consume the old refresh token
 * *and* issue the new one — needs a transaction, but it must not know what a Postgres
 * client is. So the unit of work is a port: `run(fn)` executes `fn` atomically, and the
 * adapter decides what atomic means.
 *
 * Nested calls join the outer transaction rather than opening a second one, so one use
 * case can compose another safely.
 */
import { definePort } from '../repositories/define-port.js';

export const TransactionServicePort = definePort('TransactionService', ['run', 'isActive']);
