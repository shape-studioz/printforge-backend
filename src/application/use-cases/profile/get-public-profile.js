/** What anybody else sees. No email, no mobile, no onboarding state. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { userMapper } from '../../mappers/index.js';

export function makeGetPublicProfile({ userRepository }) {
  return withDomainErrors(async function getPublicProfile({ userId, viewerId = null }) {
    const row = await userRepository.findPublicProfileById(userId, viewerId);
    if (!row) throw new NotFoundError('User');
    // `following` is filled in by the follows use cases in phase 5; until then nobody
    // follows anybody and the field is honestly false rather than absent.
    return userMapper.toApiPublicProfile(row, { following: false });
  });
}
