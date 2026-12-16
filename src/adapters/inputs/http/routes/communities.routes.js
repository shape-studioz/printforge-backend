/**
 * `/v1/communities`.
 *
 * `/mine` and the id-shaped routes are declared before `/:idOrSlug`, which accepts a
 * slug and would otherwise swallow them.
 */
import { Router } from 'express';
import * as validator from '../validators/community.validator.js';

export function makeCommunityRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, optionalAuth, limiters } = middleware;
  const router = Router();

  router.get('/', optionalAuth, validate({ query: validator.listCommunitiesQuery }), callback(controllers.list));

  router.post(
    '/',
    requireAuth,
    limiters.write,
    validate({ body: validator.createCommunityBody }),
    callback(controllers.create),
  );

  router.get('/mine', requireAuth, validate({ query: validator.pageQuery }), callback(controllers.listMine));

  router.patch(
    '/:communityId',
    requireAuth,
    limiters.write,
    validate({ params: validator.communityIdParam, body: validator.updateCommunityBody }),
    callback(controllers.update),
  );

  router.delete(
    '/:communityId',
    requireAuth,
    validate({ params: validator.communityIdParam }),
    callback(controllers.remove),
  );

  router.post(
    '/:communityId/join',
    requireAuth,
    limiters.write,
    validate({ params: validator.communityIdParam }),
    callback(controllers.join),
  );

  router.post(
    '/:communityId/leave',
    requireAuth,
    validate({ params: validator.communityIdParam }),
    callback(controllers.leave),
  );

  router.get(
    '/:communityId/members',
    optionalAuth,
    validate({ params: validator.communityIdParam, query: validator.membersQuery }),
    callback(controllers.listMembers),
  );

  router.put(
    '/:communityId/members/:userId',
    requireAuth,
    validate({ params: validator.communityMemberParams, body: validator.setMembershipBody }),
    callback(controllers.setMembership),
  );

  router.get(
    '/:communityId/posts',
    optionalAuth,
    validate({ params: validator.communityIdParam, query: validator.communityPostsQuery }),
    callback(controllers.listPosts),
  );

  // Last: it matches a bare slug, so everything more specific must already be mounted.
  router.get(
    '/:idOrSlug',
    optionalAuth,
    validate({ params: validator.communityRefParam }),
    callback(controllers.get),
  );

  return router;
}
