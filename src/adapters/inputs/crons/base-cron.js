/**
 * The shape every scheduled job has.
 *
 * A cron is a *driving* adapter, exactly like an HTTP route: something outside calls
 * in, and the work itself is a use case. Which is the point — the sweeper is the same
 * code whether it is triggered by a schedule, by an admin endpoint or by a test.
 *
 * Overlap is refused rather than queued: a sweep that is still running when the next
 * tick fires should not get a second copy of itself competing for the same rows.
 */
export function makeCron({ name, run, logger }) {
  let running = false;

  return {
    name,

    async execute(input = {}) {
      if (running) {
        logger.warn({ cron: name }, 'skipped — the previous run has not finished');
        return { skipped: true };
      }

      running = true;
      const startedAt = Date.now();
      try {
        const result = await run(input);
        logger.info({ cron: name, durationMs: Date.now() - startedAt, result }, 'cron finished');
        return result;
      } catch (err) {
        logger.error({ err, cron: name, durationMs: Date.now() - startedAt }, 'cron failed');
        throw err;
      } finally {
        running = false;
      }
    },
  };
}
