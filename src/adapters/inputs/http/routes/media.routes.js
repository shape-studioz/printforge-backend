/** `/v1/media`. */
import { Router } from 'express';
import * as validator from '../validators/media.validator.js';

export function makeMediaRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, optionalAuth, limiters } = middleware;
  const router = Router();

  router.post(
    '/uploads',
    requireAuth,
    limiters.upload,
    validate({ body: validator.createUploadBody }),
    callback(controllers.createUpload),
  );

  router.post(
    '/uploads/:mediaId/commit',
    requireAuth,
    validate({ params: validator.mediaIdParam, body: validator.commitUploadBody }),
    callback(controllers.commitUpload),
  );

  router.get('/:mediaId', optionalAuth, validate({ params: validator.mediaIdParam }), callback(controllers.get));
  router.delete('/:mediaId', requireAuth, validate({ params: validator.mediaIdParam }), callback(controllers.remove));

  return router;
}
