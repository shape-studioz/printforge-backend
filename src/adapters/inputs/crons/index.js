/** The cron layer's composition root. */
import { makeSweepAbandonedMediaCron } from './sweep-abandoned-media.cron.js';

export function makeCrons({ useCases, logger }) {
  return {
    sweepAbandonedMedia: makeSweepAbandonedMediaCron({ useCases, logger }),
  };
}

export { makeCron } from './base-cron.js';
export { makeSweepAbandonedMediaCron };
