/**
 * Probes and client config.
 *
 * Unversioned and unauthenticated, at the fixed paths a platform expects.
 */
import { Router } from 'express';

export function makeHealthRoutes({ controllers, callback }) {
  const router = Router();
  router.get('/health', callback(controllers.live));
  router.get('/health/ready', callback(controllers.ready));
  return router;
}

export function makeConfigRoutes({ controllers, callback }) {
  const router = Router();
  router.get('/config', callback(controllers.config));
  return router;
}
