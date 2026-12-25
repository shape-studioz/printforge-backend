/** What anybody else sees. No email, no mobile, no onboarding state. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { canViewProfile } from '../social/profile-access.js';
import { userMapper } from '../../mappers/index.js';

export function makeGetPublicProfile({ userRepository }) {
  return withDomainErrors(async function getPublicProfile({ userId, viewerId = null }) {
    const row = await userRepository.findPublicProfileById(userId, viewerId);
    // To someone they blocked, a person is simply not there.
    if (!row || row.blocked_viewer) throw new NotFoundError('User');
    return userMapper.toApiPublicProfile(row, { canView: canViewProfile(row) });
  });
}
