/** Set the complete list of interests. Same whole-set semantics as the filament chips. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeReplaceInterests({ userRepository, transaction }) {
  return withDomainErrors(async function replaceInterests({ userId, interests }) {
    const unique = [...new Set(interests)];
    return transaction.run(() => userRepository.replaceInterests(userId, unique));
  });
}
