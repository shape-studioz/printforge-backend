/** The cron layer's composition root. */
import { makeSweepAbandonedMediaCron } from './sweep-abandoned-media.cron.js';
import { makeLiftExpiredSuspensionsCron } from './lift-expired-suspensions.cron.js';

export function makeCrons({ useCases, logger }) {
  return {
    sweepAbandonedMedia: makeSweepAbandonedMediaCron({ useCases, logger }),
    liftExpiredSuspensions: makeLiftExpiredSuspensionsCron({ useCases, logger }),
  };
}

export { makeCron } from './base-cron.js';
export { makeSweepAbandonedMediaCron, makeLiftExpiredSuspensionsCron };
