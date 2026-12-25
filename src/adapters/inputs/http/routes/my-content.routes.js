/**
 * `/v1/me/saved`, `/v1/me/activity` and `/v1/me/follow-requests`.
 *
 * Kept out of `me.routes.js` because those are the profile group's and these are the
 * content group's — the path is shared, the controllers are not. Mounting both routers
 * on `/me` keeps the URL the client expects without giving either group the other's
 * use cases.
 */
import { Router } from 'express';
import * as validator from '../validators/post.validator.js';

export function makeMyContentRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, limiters } = middleware;
  const router = Router();

  router.use(requireAuth);

  // A saved list is private — it is readable here and nowhere else, which is why no
  // `tab=saved` exists on a public profile.
  router.get('/saved', validate({ query: validator.pageQuery }), callback(controllers.posts.listSaved));
  router.get('/activity', validate({ query: validator.activityQuery }), callback(controllers.posts.listActivity));

  router.get(
    '/follow-requests',
    validate({ query: validator.pageQuery }),
    callback(controllers.social.listFollowRequests),
  );
  router.put(
    '/follow-requests/:id',
    limiters.write,
    validate({ params: validator.userIdParam, body: validator.followRequestBody }),
    callback(controllers.social.answerFollowRequest),
  );

  return router;
}
