/**
 * Finish setup — checked, not taken on trust.
 *
 * The client could be an old build or a script, and an account that reaches the feed
 * with no role and no machines produces an empty, broken-looking Home. The entity owns
 * the rule (`missingForOnboarding`), so a cron job or an admin tool cannot walk past it
 * either, and the list of what is missing comes back so the app can send the person to
 * the right screen instead of saying "something is wrong".
 */
import { NotFoundError, ValidationError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { userMapper } from '../../mappers/index.js';

export function makeCompleteOnboarding({ userRepository }) {
  return withDomainErrors(async function completeOnboarding({ userId }) {
    const row = await userRepository.findProfileById(userId);
    if (!row) throw new NotFoundError('Account');

    const user = userMapper.toDomainUser(row, {
      ownedPrinters: row.printers ?? [],
      materialIds: (row.materials ?? []).map((m) => m.id),
      interests: row.interests ?? [],
    });

    const missing = user.missingForOnboarding();
    if (missing.length) throw new ValidationError(missing, 'Setup is not finished yet.');

    const completed = await userRepository.completeOnboarding(userId);
    return userMapper.toApiOnboarding(completed);
  });
}
