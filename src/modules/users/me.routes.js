/**
 * `/v1/me` — everything about the signed-in person.
 *
 * None of these use `requireOnboarded`: they *are* the onboarding flow, and gating them
 * on a finished profile locks a half-signed-up account out of finishing.
 */
import { Router } from 'express';
import { asyncHandler } from '../../shared/http/index.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/rateLimit.js';
import { usersController } from './users.controller.js';
import {
  updateProfileBody,
  onboardingStepBody,
  addPrinterBody,
  updatePrinterBody,
  replaceMaterialsBody,
  replaceInterestsBody,
  rowIdParam,
} from './users.schema.js';

const router = Router();

router.use(requireAuth);

router.get('/', asyncHandler(usersController.me));
router.patch('/', writeLimiter, validate({ body: updateProfileBody }), asyncHandler(usersController.updateMe));
router.delete('/', asyncHandler(usersController.deleteMe));

router.get('/onboarding', asyncHandler(usersController.onboarding));
router.put('/onboarding/step', validate({ body: onboardingStepBody }), asyncHandler(usersController.setOnboardingStep));
router.post('/onboarding/complete', asyncHandler(usersController.completeOnboarding));

router.get('/printers', asyncHandler(usersController.listPrinters));
router.post('/printers', writeLimiter, validate({ body: addPrinterBody }), asyncHandler(usersController.addPrinter));
router.patch(
  '/printers/:rowId',
  validate({ params: rowIdParam, body: updatePrinterBody }),
  asyncHandler(usersController.updatePrinter),
);
router.delete('/printers/:rowId', validate({ params: rowIdParam }), asyncHandler(usersController.removePrinter));

router.get('/materials', asyncHandler(usersController.listMaterials));
router.put('/materials', validate({ body: replaceMaterialsBody }), asyncHandler(usersController.replaceMaterials));

router.get('/interests', asyncHandler(usersController.listInterests));
router.put('/interests', validate({ body: replaceInterestsBody }), asyncHandler(usersController.replaceInterests));

router.get('/stats', asyncHandler(usersController.stats));

export default router;
