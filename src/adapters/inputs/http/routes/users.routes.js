/**
 * `/v1/users` — other people.
 *
 * `optionalAuth`, not `requireAuth`: a profile is readable signed out, and the
 * signed-in viewer only changes the `viewer` block on the response.
 */
import { Router } from 'express';
import * as validator from '../validators/profile.validator.js';

export function makeUsersRoutes({ controllers, middleware, callback }) {
  const { validate, optionalAuth } = middleware;
  const router = Router();

  router.get('/:id', optionalAuth, validate({ params: validator.userIdParam }), callback(controllers.publicProfile));

  return router;
}
