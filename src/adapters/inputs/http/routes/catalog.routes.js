/**
 * `/v1/catalog`.
 *
 * Public: the printer picker and the filament chips are part of onboarding, which
 * happens before there is a session to authenticate with.
 */
import { Router } from 'express';
import * as validator from '../validators/catalog.validator.js';

export function makeCatalogRoutes({ controllers, middleware, callback }) {
  const { validate } = middleware;
  const router = Router();

  router.get('/version', callback(controllers.versions));

  router.get('/printers', validate({ query: validator.listPrintersQuery }), callback(controllers.listPrinters));
  router.get('/printers/brands', callback(controllers.listBrands));
  router.get('/printers/:id', validate({ params: validator.printerIdParam }), callback(controllers.getPrinter));

  router.get('/materials', validate({ query: validator.listMaterialsQuery }), callback(controllers.listMaterials));
  router.get('/symptoms', validate({ query: validator.listSymptomsQuery }), callback(controllers.listSymptoms));

  return router;
}
