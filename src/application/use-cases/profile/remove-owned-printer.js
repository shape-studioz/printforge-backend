/**
 * Remove a machine, and tidy up after it.
 *
 * Removing the last resin machine also drops the resin filaments from the profile.
 * Otherwise someone who sold their Saturn keeps answering as if they print resin, and
 * the Home "fixes for your filament" strip keeps suggesting resin fixes. Both writes
 * are in one transaction so the profile is never half-consistent.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { userMapper } from '../../mappers/index.js';

export function makeRemoveOwnedPrinter({ userRepository, transaction }) {
  return withDomainErrors(async function removeOwnedPrinter({ userId, rowId }) {
    return transaction.run(async () => {
      const removed = await userRepository.removeOwnedPrinter({ userId, rowId });
      if (!removed) throw new NotFoundError('Machine');

      const technologies = await userRepository.listOwnedTechnologies(userId);
      await userRepository.retainMaterialsForTechnologies(userId, technologies);

      const rows = await userRepository.listOwnedPrinters(userId);
      return rows.map(userMapper.toApiOwnedPrinter);
    });
  });
}
