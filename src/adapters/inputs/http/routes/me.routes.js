/**
 * `/v1/me` — everything about the signed-in person.
 *
 * None of these use `requireOnboarded`: they **are** the onboarding flow, and gating
 * them on a finished profile locks a half-signed-up account out of finishing.
 */
import { Router } from 'express';
import * as validator from '../validators/profile.validator.js';

export function makeMeRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, limiters } = middleware;
  const router = Router();

  router.use(requireAuth);

  router.get('/', callback(controllers.me));
  router.patch('/', limiters.write, validate({ body: validator.updateProfileBody }), callback(controllers.updateMe));
  router.delete('/', callback(controllers.deleteMe));

  router.get('/onboarding', callback(controllers.onboarding));
  router.put(
    '/onboarding/step',
    validate({ body: validator.onboardingStepBody }),
    callback(controllers.setOnboardingStep),
  );
  router.post('/onboarding/complete', callback(controllers.completeOnboarding));

  router.get('/printers', callback(controllers.listPrinters));
  router.post(
    '/printers',
    limiters.write,
    validate({ body: validator.addPrinterBody }),
    callback(controllers.addPrinter),
  );
  router.patch(
    '/printers/:rowId',
    validate({ params: validator.rowIdParam, body: validator.updatePrinterBody }),
    callback(controllers.updatePrinter),
  );
  router.delete('/printers/:rowId', validate({ params: validator.rowIdParam }), callback(controllers.removePrinter));

  router.get('/materials', callback(controllers.listMaterials));
  router.put('/materials', validate({ body: validator.replaceMaterialsBody }), callback(controllers.replaceMaterials));

  router.get('/interests', callback(controllers.listInterests));
  router.put('/interests', validate({ body: validator.replaceInterestsBody }), callback(controllers.replaceInterests));

  router.get('/stats', callback(controllers.stats));

  return router;
}
