/**
 * `/v1/users/:id` — the social half of someone else's profile.
 *
 * `optionalAuth` on the reads: a shared profile link opens signed out, and signing in
 * only fills in the `viewer.following` flags.
 */
import { Router } from 'express';
import * as validator from '../validators/post.validator.js';
import * as safety from '../validators/moderation.validator.js';

export function makeUserSocialRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, optionalAuth, limiters } = middleware;
  const router = Router();

  router.put(
    '/:id/follow',
    requireAuth,
    limiters.write,
    validate({ params: validator.userIdParam, body: validator.followBody }),
    callback(controllers.social.setFollow),
  );

  router.put(
    '/:id/block',
    requireAuth,
    limiters.write,
    validate({ params: validator.userIdParam, body: safety.blockBody }),
    callback(controllers.moderation.setBlock),
  );

  router.get(
    '/:id/followers',
    optionalAuth,
    validate({ params: validator.userIdParam, query: validator.pageQuery }),
    callback(controllers.social.listFollowers),
  );

  router.get(
    '/:id/following',
    optionalAuth,
    validate({ params: validator.userIdParam, query: validator.pageQuery }),
    callback(controllers.social.listFollowing),
  );

  router.get(
    '/:id/posts',
    optionalAuth,
    validate({ params: validator.userIdParam, query: validator.profileTabQuery }),
    callback(controllers.social.listUserPosts),
  );

  return router;
}
