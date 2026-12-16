/**
 * The read-only surfaces that are not a single thread: the feed, explore's tabs, search
 * and the Fixes library.
 *
 * `/feed` needs a signed-in person — it is built from who you follow and what you own.
 * The rest work signed out, which is what makes a shared link open to something.
 */
import { Router } from 'express';
import * as validator from '../validators/post.validator.js';

export function makeDiscoverRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, optionalAuth } = middleware;
  const router = Router();

  router.get('/feed', requireAuth, validate({ query: validator.feedQuery }), callback(controllers.posts.feed));

  router.get(
    '/explore',
    optionalAuth,
    validate({ query: validator.listPostsQuery }),
    callback(controllers.posts.list),
  );

  router.get(
    '/search/posts',
    optionalAuth,
    validate({ query: validator.listPostsQuery }),
    callback(controllers.posts.list),
  );

  router.get(
    '/search/people',
    optionalAuth,
    validate({ query: validator.peopleSearchQuery }),
    callback(controllers.social.searchPeople),
  );

  router.get(
    '/fixes',
    optionalAuth,
    validate({ query: validator.fixesQuery }),
    callback(controllers.posts.listFixes),
  );

  router.get(
    '/tags/trending',
    validate({ query: validator.trendingTagsQuery }),
    callback(controllers.posts.trendingTags),
  );

  return router;
}
