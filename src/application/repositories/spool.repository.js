/**
 * The filament shelf and its ledger.
 *
 * Spools and usage rows share a port because they are never written apart: moving
 * `remaining_grams` without the row that explains it is the bug this grouping exists to
 * make hard.
 */
import { definePort } from './define-port.js';

export const SpoolRepositoryPort = definePort('SpoolRepository', [
  'create',
  'findById',
  'update',
  'softDelete',
  'list',
  'adjustRemaining',
  'setFinished',
  'recordUsage',
  'listUsage',
  'totalUsed',
]);
