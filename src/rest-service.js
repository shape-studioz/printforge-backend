/**
 * The route table.
 *
 * One file that lists every mounted group, so "what does this API expose" is answerable
 * by reading thirty lines instead of walking a directory tree. The Salesmate Node
 * services keep a `rest-service.js` for exactly this reason, and this is the same idea.
 *
 * It takes the controllers, the middleware and the express↔controller callback rather
 * than importing them: everything concrete is chosen once, in `infrastructure/
 * container.js`, and this file only decides what lives at which path.
 */
import { Router } from 'express';
import {
  makeAuthRoutes,
  makeMeRoutes,
  makeUsersRoutes,
  makeCatalogRoutes,
  makeMediaRoutes,
  makePostRoutes,
  makeAnswerRoutes,
  makeCommentRoutes,
  makeDiscoverRoutes,
  makeMyContentRoutes,
  makeUserSocialRoutes,
  makeCommunityRoutes,
  makePrintRequestRoutes,
  makeConversationRoutes,
  makeNotificationRoutes,
  makeToolRoutes,
  makeReportRoutes,
  makeMyBlockRoutes,
  makeAdminRoutes,
  makeHealthRoutes,
  makeConfigRoutes,
} from './adapters/inputs/http/routes/index.js';

export function mountRoutes(app, { controllers, middleware, callback }) {
  // Unversioned: the probes a platform expects at a fixed path.
  app.use('/', makeHealthRoutes({ controllers: controllers.health, callback }));

  const v1 = Router();

  v1.use('/', makeConfigRoutes({ controllers: controllers.health, callback }));
  v1.use('/catalog', makeCatalogRoutes({ controllers: controllers.catalog, middleware, callback }));
  v1.use('/auth', makeAuthRoutes({ controllers: controllers.auth, middleware, callback }));
  v1.use('/me', makeMeRoutes({ controllers: controllers.profile, middleware, callback }));
  v1.use('/me', makeMyContentRoutes({ controllers, middleware, callback }));
  v1.use('/users', makeUsersRoutes({ controllers: controllers.profile, middleware, callback }));
  v1.use('/users', makeUserSocialRoutes({ controllers, middleware, callback }));
  v1.use('/media', makeMediaRoutes({ controllers: controllers.media, middleware, callback }));

  // Content. `/posts` carries the thread and everything read inside it; answers and
  // comments are addressed directly once the client holds their id.
  v1.use('/posts', makePostRoutes({ controllers, middleware, callback }));
  v1.use('/answers', makeAnswerRoutes({ controllers: controllers.answers, middleware, callback }));
  v1.use('/comments', makeCommentRoutes({ controllers: controllers.comments, middleware, callback }));
  v1.use('/', makeDiscoverRoutes({ controllers, middleware, callback }));

  v1.use('/communities', makeCommunityRoutes({ controllers: controllers.communities, middleware, callback }));

  v1.use(
    '/print-requests',
    makePrintRequestRoutes({ controllers: controllers.printRequests, middleware, callback }),
  );

  v1.use(
    '/conversations',
    makeConversationRoutes({ controllers: controllers.conversations, middleware, callback }),
  );

  v1.use(
    '/notifications',
    makeNotificationRoutes({ controllers: controllers.notifications, middleware, callback }),
  );
  v1.use('/tools', makeToolRoutes({ controllers: controllers.tools, middleware, callback }));

  v1.use('/reports', makeReportRoutes({ controllers: controllers.moderation, middleware, callback }));
  v1.use('/me', makeMyBlockRoutes({ controllers: controllers.moderation, middleware, callback }));
  v1.use('/admin', makeAdminRoutes({ controllers: controllers.admin, middleware, callback }));

  // Later phases mount here, e.g.:
  // v1.use('/reports', makeReportRoutes({ … }));

  app.use('/v1', v1);

  return app;
}
