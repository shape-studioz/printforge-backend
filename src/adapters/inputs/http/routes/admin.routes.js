/**
 * `/v1/admin` — moderators and admins only.
 *
 * The role gate is applied once, on the router, rather than per route: a moderation
 * endpoint added later without a gate is the kind of mistake that is only found from
 * the outside.
 */
import { Router } from 'express';
import * as validator from '../validators/moderation.validator.js';

export function makeAdminRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, requireRole } = middleware;
  const router = Router();

  router.use(requireAuth, requireRole('moderator', 'admin'));

  router.get('/reports', validate({ query: validator.listReportsQuery }), callback(controllers.listReports));
  router.get(
    '/reports/:reportId',
    validate({ params: validator.reportIdParam }),
    callback(controllers.getReport),
  );
  router.post(
    '/reports/:reportId/claim',
    validate({ params: validator.reportIdParam }),
    callback(controllers.claimReport),
  );
  router.post(
    '/reports/:reportId/resolve',
    validate({ params: validator.reportIdParam, body: validator.resolveBody }),
    callback(controllers.resolveReport),
  );

  router.post(
    '/content/restore',
    validate({ body: validator.restoreBody }),
    callback(controllers.restoreContent),
  );

  router.post(
    '/users/:userId/suspend',
    validate({ params: validator.userIdParam, body: validator.suspendBody }),
    callback(controllers.suspendUser),
  );
  router.post(
    '/users/:userId/unsuspend',
    validate({ params: validator.userIdParam }),
    callback(controllers.unsuspendUser),
  );

  // The trail records what moderators did, so only an admin reads it.
  router.get(
    '/audit-logs',
    requireRole('admin'),
    validate({ query: validator.auditQuery }),
    callback(controllers.listAuditLogs),
  );

  return router;
}
