/**
 * The catalog is public: the printer picker and the filament chips are part of
 * onboarding, which happens before there is a session to authenticate with.
 */
import { Router } from 'express';
import { asyncHandler } from '../../shared/http/index.js';
import { validate } from '../../middleware/validate.js';
import { catalogController } from './catalog.controller.js';
import { listPrintersQuery, listMaterialsQuery, listSymptomsQuery, printerIdParam } from './catalog.schema.js';

const router = Router();

router.get('/version', asyncHandler(catalogController.versions));

router.get('/printers', validate({ query: listPrintersQuery }), asyncHandler(catalogController.listPrinters));
router.get('/printers/brands', asyncHandler(catalogController.listBrands));
router.get('/printers/:id', validate({ params: printerIdParam }), asyncHandler(catalogController.getPrinter));

router.get('/materials', validate({ query: listMaterialsQuery }), asyncHandler(catalogController.listMaterials));
router.get('/symptoms', validate({ query: listSymptomsQuery }), asyncHandler(catalogController.listSymptoms));

export default router;
