/**
 * Blocking.
 *
 * Deliberately one-sided to set up and symmetric in effect: the person blocked is never
 * told, and neither sees the other's content. The asymmetry people expect — "they can
 * still see me" — is the one that makes blocking useless.
 */
import { DomainError } from '../errors.js';

export function assertBlockable({ blockerId, blockedId }) {
  if (!blockerId || !blockedId) {
    throw new DomainError('Say who to block.', 'BLOCK_TARGET_MISSING');
  }
  if (blockerId === blockedId) {
    throw new DomainError('You cannot block yourself.', 'BLOCK_SELF');
  }
}
