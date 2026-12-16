/** The signed-in person's whole profile — one round trip, including machines and chips. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { userMapper } from '../../mappers/index.js';

export function makeGetMyProfile({ userRepository }) {
  return withDomainErrors(async function getMyProfile({ userId }) {
    const row = await userRepository.findProfileById(userId);
    if (!row) throw new NotFoundError('Account');
    return userMapper.toApiOwnProfile(row);
  });
}
