/** `/v1/comments/:commentId`. */
import { Router } from 'express';
import * as validator from '../validators/post.validator.js';

export function makeCommentRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, limiters } = middleware;
  const router = Router();

  router.use(requireAuth);

  router.patch(
    '/:commentId',
    limiters.write,
    validate({ params: validator.commentIdParam, body: validator.updateCommentBody }),
    callback(controllers.update),
  );

  router.delete('/:commentId', validate({ params: validator.commentIdParam }), callback(controllers.remove));

  router.put(
    '/:commentId/like',
    validate({ params: validator.commentIdParam, body: validator.likeBody }),
    callback(controllers.setLike),
  );

  return router;
}
