/**
 * `/v1/posts` — the thread, and everything hanging off it.
 *
 * Answers and comments are mounted here rather than in their own top-level groups
 * because a thread is how they are always read: `/v1/posts/:postId/answers` is a page
 * of a question, not a collection of its own. Editing one is addressed directly, in
 * `answers.routes.js` and `comments.routes.js`, since by then the client has the id.
 */
import { Router } from 'express';
import * as validator from '../validators/post.validator.js';

export function makePostRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, optionalAuth, limiters } = middleware;
  const router = Router();

  router.get('/', optionalAuth, validate({ query: validator.listPostsQuery }), callback(controllers.posts.list));

  router.post(
    '/',
    requireAuth,
    limiters.write,
    validate({ body: validator.createPostBody }),
    callback(controllers.posts.create),
  );

  // Declared before `/:postId` — otherwise "similar" is read as an id and rejected as
  // a malformed UUID.
  router.get('/similar', optionalAuth, validate({ query: validator.similarQuery }), callback(controllers.posts.similar));

  router.get(
    '/:postId',
    optionalAuth,
    validate({ params: validator.postIdParam }),
    callback(controllers.posts.get),
  );

  router.patch(
    '/:postId',
    requireAuth,
    limiters.write,
    validate({ params: validator.postIdParam, body: validator.updatePostBody }),
    callback(controllers.posts.update),
  );

  router.delete(
    '/:postId',
    requireAuth,
    validate({ params: validator.postIdParam }),
    callback(controllers.posts.remove),
  );

  // PUT, not POST: setting a like to a value is idempotent, and a retry after a dropped
  // response must not toggle it back off.
  router.put(
    '/:postId/like',
    requireAuth,
    validate({ params: validator.postIdParam, body: validator.likeBody }),
    callback(controllers.posts.setLike),
  );

  router.put(
    '/:postId/save',
    requireAuth,
    validate({ params: validator.postIdParam, body: validator.saveBody }),
    callback(controllers.posts.setSave),
  );

  router.post(
    '/:postId/view',
    requireAuth,
    validate({ params: validator.postIdParam }),
    callback(controllers.posts.recordView),
  );

  // ── Answers, in the thread they belong to ──────────────────────────────────
  router.get(
    '/:postId/answers',
    optionalAuth,
    validate({ params: validator.postIdParam, query: validator.listAnswersQuery }),
    callback(controllers.answers.list),
  );

  router.post(
    '/:postId/answers',
    requireAuth,
    limiters.write,
    validate({ params: validator.postIdParam, body: validator.createAnswerBody }),
    callback(controllers.answers.create),
  );

  router.put(
    '/:postId/answers/:answerId/accept',
    requireAuth,
    validate({ params: validator.postAnswerParams, body: validator.acceptBody }),
    callback(controllers.answers.accept),
  );

  // ── Comments ───────────────────────────────────────────────────────────────
  router.get(
    '/:postId/comments',
    optionalAuth,
    validate({ params: validator.postIdParam, query: validator.listCommentsQuery }),
    callback(controllers.comments.list),
  );

  router.post(
    '/:postId/comments',
    requireAuth,
    limiters.write,
    validate({ params: validator.postIdParam, body: validator.createCommentBody }),
    callback(controllers.comments.create),
  );

  return router;
}
