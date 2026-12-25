/**
 * May this viewer see inside a profile: its posts, machines, followers and following?
 *
 * One rule for the profile and for the lists that hang off it. It reads the flags
 * `findPublicProfileById` computes for a viewer.
 */
import { ForbiddenError, NotFoundError } from '../../errors/index.js';

export function canViewProfile(row) {
  if (row.is_self) return true;
  if (row.viewer_blocked || row.blocked_viewer) return false;
  return !row.is_private || Boolean(row.viewer_following);
}

export async function assertCanViewProfile({ userRepository, userId, viewerId }) {
  const row = await userRepository.findPublicProfileById(userId, viewerId);
  if (!row || row.blocked_viewer) throw new NotFoundError('User');
  if (!canViewProfile(row)) {
    throw new ForbiddenError('This account is private. Follow them to see this.', 'PROFILE_PRIVATE');
  }
}
