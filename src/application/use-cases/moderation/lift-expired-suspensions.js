/**
 * Reopen every account whose suspension has run out.
 *
 * One statement rather than a row-at-a-time loop: there is nothing per-account to
 * decide, and a sweep that takes a hundred round trips is a sweep that gets run less
 * often than it should.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeLiftExpiredSuspensions({ userRepository, clock, logger = null }) {
  return withDomainErrors(async function liftExpiredSuspensions() {
    const lifted = await userRepository.liftExpiredSuspensions({ now: clock.now() });
    if (lifted > 0) logger?.info({ lifted }, 'suspensions expired and were lifted');
    return { lifted };
  });
}
