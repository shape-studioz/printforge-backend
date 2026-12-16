/**
 * The print history.
 *
 * Every method is scoped by the owner: there is no cross-user read of this table, and
 * the port's shape is the easiest place to make that obvious.
 */
import { definePort } from './define-port.js';

export const PrintLogRepositoryPort = definePort('PrintLogRepository', [
  'create',
  'findById',
  'update',
  'softDelete',
  'list',
  'summary',
  'byPrinter',
]);
