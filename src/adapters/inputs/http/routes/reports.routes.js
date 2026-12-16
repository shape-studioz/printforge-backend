/** `/v1/reports` — filing one, and seeing what came of yours. */
import { Router } from 'express';
import * as validator from '../validators/moderation.validator.js';

export function makeReportRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, limiters } = middleware;
  const router = Router();

  router.use(requireAuth);

  router.post(
    '/',
    limiters.write,
    validate({ body: validator.createReportBody }),
    callback(controllers.createReport),
  );
  router.get('/mine', validate({ query: validator.listMineQuery }), callback(controllers.listMyReports));

  return router;
}

/**
 * `/v1/me/blocks` — the list of people you have blocked.
 *
 * Mounted beside the other `/me` router rather than inside it, so the profile routes
 * keep their own controllers and this one keeps its own.
 */
export function makeMyBlockRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth } = middleware;
  const router = Router();

  router.get(
    '/blocks',
    requireAuth,
    validate({ query: validator.listBlockedQuery }),
    callback(controllers.listBlocked),
  );

  return router;
}
