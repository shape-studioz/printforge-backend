/** `/v1/notifications` — all of it is about the signed-in person. */
import { Router } from 'express';
import * as validator from '../validators/notification.validator.js';

export function makeNotificationRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth } = middleware;
  const router = Router();

  router.use(requireAuth);

  router.get('/', validate({ query: validator.listQuery }), callback(controllers.list));
  router.get('/unread-count', callback(controllers.unreadCount));
  router.post('/read', validate({ body: validator.readBody }), callback(controllers.markRead));

  router.get('/preferences', callback(controllers.getPreferences));
  router.put('/preferences', validate({ body: validator.preferenceBody }), callback(controllers.setPreference));

  router.post('/devices', validate({ body: validator.registerDeviceBody }), callback(controllers.registerDevice));
  router.delete(
    '/devices/:token',
    validate({ params: validator.deviceTokenParam }),
    callback(controllers.unregisterDevice),
  );

  return router;
}
