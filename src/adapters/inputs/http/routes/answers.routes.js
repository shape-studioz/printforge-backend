/** `/v1/answers/:answerId` — editing, deleting and voting, once the client has the id. */
import { Router } from 'express';
import * as validator from '../validators/post.validator.js';

export function makeAnswerRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, limiters } = middleware;
  const router = Router();

  router.use(requireAuth);

  router.patch(
    '/:answerId',
    limiters.write,
    validate({ params: validator.answerIdParam, body: validator.updateAnswerBody }),
    callback(controllers.update),
  );

  router.delete('/:answerId', validate({ params: validator.answerIdParam }), callback(controllers.remove));

  router.put(
    '/:answerId/vote',
    validate({ params: validator.answerIdParam, body: validator.voteBody }),
    callback(controllers.vote),
  );

  return router;
}
