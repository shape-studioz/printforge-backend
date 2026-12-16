/**
 * `/v1/print-requests`.
 *
 * The board is readable signed out — a job posted here is meant to be found — but every
 * write, and the offer list, needs an account.
 */
import { Router } from 'express';
import * as validator from '../validators/print-request.validator.js';

export function makePrintRequestRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, optionalAuth, limiters } = middleware;
  const router = Router();

  router.get('/', optionalAuth, validate({ query: validator.listRequestsQuery }), callback(controllers.list));

  router.post(
    '/',
    requireAuth,
    limiters.write,
    validate({ body: validator.createRequestBody }),
    callback(controllers.create),
  );

  // Before `/:requestId`, which would otherwise read "mine" and "offers" as ids.
  router.get('/mine', requireAuth, validate({ query: validator.myRequestsQuery }), callback(controllers.listMine));
  router.get(
    '/offers/mine',
    requireAuth,
    validate({ query: validator.pageQuery }),
    callback(controllers.listMyOffers),
  );

  router.post(
    '/offers/:offerId/accept',
    requireAuth,
    validate({ params: validator.offerIdParam }),
    callback(controllers.acceptOffer),
  );

  router.post(
    '/offers/:offerId/respond',
    requireAuth,
    validate({ params: validator.offerIdParam, body: validator.offerActionBody }),
    callback(controllers.respondToOffer),
  );

  router.get(
    '/:requestId',
    optionalAuth,
    validate({ params: validator.requestIdParam }),
    callback(controllers.get),
  );

  router.patch(
    '/:requestId',
    requireAuth,
    limiters.write,
    validate({ params: validator.requestIdParam, body: validator.updateRequestBody }),
    callback(controllers.update),
  );

  router.delete(
    '/:requestId',
    requireAuth,
    validate({ params: validator.requestIdParam }),
    callback(controllers.cancel),
  );

  router.put(
    '/:requestId/status',
    requireAuth,
    validate({ params: validator.requestIdParam, body: validator.statusBody }),
    callback(controllers.setStatus),
  );

  router.post(
    '/:requestId/offers',
    requireAuth,
    limiters.write,
    validate({ params: validator.requestIdParam, body: validator.createOfferBody }),
    callback(controllers.createOffer),
  );

  router.get(
    '/:requestId/offers',
    requireAuth,
    validate({ params: validator.requestIdParam, query: validator.pageQuery }),
    callback(controllers.listOffers),
  );

  return router;
}
