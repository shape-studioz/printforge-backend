/** `/v1/tools` — every route here is about the signed-in person's own workshop. */
import { Router } from 'express';
import * as validator from '../validators/tool.validator.js';

export function makeToolRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth } = middleware;
  const router = Router();

  router.use(requireAuth);

  // The calculator and its settings come before anything id-shaped.
  router.get('/costs/defaults', callback(controllers.getCostDefaults));
  router.put(
    '/costs/defaults',
    validate({ body: validator.costDefaultsBody }),
    callback(controllers.updateCostDefaults),
  );
  router.get('/costs/estimate', validate({ query: validator.estimateQuery }), callback(controllers.estimate));

  router.get('/logs/summary', validate({ query: validator.summaryQuery }), callback(controllers.summary));
  router.post('/logs', validate({ body: validator.createLogBody }), callback(controllers.createLog));
  router.get('/logs', validate({ query: validator.listLogsQuery }), callback(controllers.listLogs));
  router.get('/logs/:logId', validate({ params: validator.logIdParam }), callback(controllers.getLog));
  router.patch(
    '/logs/:logId',
    validate({ params: validator.logIdParam, body: validator.updateLogBody }),
    callback(controllers.updateLog),
  );
  router.delete('/logs/:logId', validate({ params: validator.logIdParam }), callback(controllers.deleteLog));

  router.post('/spools', validate({ body: validator.createSpoolBody }), callback(controllers.createSpool));
  router.get('/spools', validate({ query: validator.listSpoolsQuery }), callback(controllers.listSpools));
  router.get('/spools/:spoolId', validate({ params: validator.spoolIdParam }), callback(controllers.getSpool));
  router.patch(
    '/spools/:spoolId',
    validate({ params: validator.spoolIdParam, body: validator.updateSpoolBody }),
    callback(controllers.updateSpool),
  );
  router.delete(
    '/spools/:spoolId',
    validate({ params: validator.spoolIdParam }),
    callback(controllers.deleteSpool),
  );
  router.put(
    '/spools/:spoolId/finished',
    validate({ params: validator.spoolIdParam, body: validator.finishedBody }),
    callback(controllers.setSpoolFinished),
  );
  router.post(
    '/spools/:spoolId/usage',
    validate({ params: validator.spoolIdParam, body: validator.usageBody }),
    callback(controllers.recordUsage),
  );
  router.get(
    '/spools/:spoolId/usage',
    validate({ params: validator.spoolIdParam, query: validator.usageQuery }),
    callback(controllers.listUsage),
  );

  return router;
}
