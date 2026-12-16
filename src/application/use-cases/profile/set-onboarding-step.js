/**
 * Record where someone has got to in setup.
 *
 * Today the app keeps this in memory and writes three booleans to DataStore, so killing
 * it mid-setup loses the printers, materials and interests they picked. Writing each
 * step as it completes is what makes setup resume — on this device or another one.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { userMapper } from '../../mappers/index.js';

export function makeSetOnboardingStep({ userRepository }) {
  return withDomainErrors(async function setOnboardingStep({ userId, step }) {
    const row = await userRepository.setOnboardingStep(userId, step);
    if (!row) throw new NotFoundError('Account');
    return userMapper.toApiOnboarding(row);
  });
}
