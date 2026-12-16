#!/usr/bin/env node
/**
 * Deletes abandoned uploads: assets that were started and never committed, and assets
 * that were committed but never attached to a post, request or message.
 *
 * An abandoned composer is the normal case — someone picks three photos, changes their
 * mind and closes the app — so without this the bucket grows with files nothing points
 * at. Run it on a schedule (cron, Cloud Scheduler, a platform cron job):
 *
 *   node scripts/sweep-media.js --hours=24 --limit=500
 */
import { createContainer } from '../src/infrastructure/container.js';
import { logger } from '../src/infrastructure/logger/index.js';

const container = createContainer();

const flags = Object.fromEntries(
  process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
    const [k, v = 'true'] = a.replace(/^--/, '').split('=');
    return [k, v];
  }),
);

const olderThanHours = Number.parseInt(flags.hours ?? '24', 10);
const limit = Number.parseInt(flags.limit ?? '500', 10);

container.crons.sweepAbandonedMedia
  .execute({ olderThanHours, limit })
  .then((result) => {
    logger.info({ ...result, olderThanHours }, 'media sweep finished');
    return container.shutdown();
  })
  .then(() => process.exit(0))
  .catch(async (err) => {
    logger.error({ err: { message: err.message, stack: err.stack } }, 'media sweep failed');
    await container.shutdown().catch(() => {});
    process.exit(1);
  });
