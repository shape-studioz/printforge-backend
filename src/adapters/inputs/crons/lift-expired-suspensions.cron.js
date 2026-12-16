/**
 * Lets timed suspensions end on their own. Run it every few minutes.
 *
 * Lifting on a schedule rather than at the next sign-in matters: an account whose ban
 * expired on Tuesday should read as active to everyone — the moderator reviewing it
 * included — and not only to whoever next tries the password.
 */
import { makeCron } from './base-cron.js';

export function makeLiftExpiredSuspensionsCron({ useCases, logger }) {
  return makeCron({
    name: 'lift-expired-suspensions',
    logger,
    run: () => useCases.moderation.liftExpiredSuspensions(),
  });
}
