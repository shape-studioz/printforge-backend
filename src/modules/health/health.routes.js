/**
 * Liveness and readiness.
 *
 * `/health` answers without touching anything — it says "the process is up", which is
 * what a load balancer needs to decide whether to kill the container.
 * `/health/ready` checks the dependencies, which is what a deploy needs before it sends
 * traffic. Keeping them apart stops a slow database from triggering a restart loop.
 */
import { Router } from 'express';
import { asyncHandler } from '../../shared/http/index.js';
import { checkConnection } from '../../db/pool.js';
import config from '../../config/index.js';

const router = Router();
const startedAt = Date.now();

router.get('/health', (req, res) => {
  res.json({ status: 'ok', uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) });
});

router.get(
  '/health/ready',
  asyncHandler(async (req, res) => {
    const checks = {};

    const dbStart = Date.now();
    try {
      await checkConnection();
      checks.database = { status: 'ok', latencyMs: Date.now() - dbStart };
    } catch (err) {
      checks.database = { status: 'down', error: err.message };
    }

    checks.storage = config.storage.enabled
      ? { status: 'configured', bucket: config.storage.bucket }
      : { status: 'not-configured' };

    const healthy = checks.database.status === 'ok';
    res.status(healthy ? 200 : 503).json({ status: healthy ? 'ready' : 'degraded', checks });
  }),
);

export default router;
