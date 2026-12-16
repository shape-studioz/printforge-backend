/** What someone prints for — drives the Explore and feed weighting. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeListInterests({ userRepository }) {
  return withDomainErrors(async function listInterests({ userId }) {
    return userRepository.listInterests(userId);
  });
}
