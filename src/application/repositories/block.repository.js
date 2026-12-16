/**
 * Who has blocked whom.
 *
 * Separate from follows: a block is not a negative follow. It is checked on writes that
 * follows never touch — messaging, offers — and the two sets have no overlap worth
 * sharing a port for.
 */
import { definePort } from './define-port.js';

export const BlockRepositoryPort = definePort('BlockRepository', [
  'block',
  'unblock',
  'isBlockedEitherWay',
  'listBlocked',
]);
