/** The counters on a profile card. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { userMapper } from '../../mappers/index.js';

export function makeGetStats({ userRepository }) {
  return withDomainErrors(async function getStats({ userId }) {
    const row = await userRepository.getStats(userId);
    if (!row) throw new NotFoundError('Account');
    return userMapper.toApiStatsRow(row);
  });
}
