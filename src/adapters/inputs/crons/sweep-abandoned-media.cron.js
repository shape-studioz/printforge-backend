/**
 * Collects uploads nobody finished. Run it on a schedule — hourly is plenty.
 *
 * All it does is call the use case, which is the whole argument for the layer split:
 * the cleanup rules live in one place and this file is the schedule's doorbell.
 */
import { makeCron } from './base-cron.js';

export function makeSweepAbandonedMediaCron({ useCases, logger, olderThanHours = 24, limit = 500 }) {
  return makeCron({
    name: 'sweep-abandoned-media',
    logger,
    run: (input) =>
      useCases.media.sweepAbandonedMedia({
        olderThanHours: input.olderThanHours ?? olderThanHours,
        limit: input.limit ?? limit,
      }),
  });
}
