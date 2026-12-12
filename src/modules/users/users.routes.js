/**
 * `/v1/users` — other people.
 *
 * `optionalAuth`, not `requireAuth`: a profile is readable signed out, and the signed-in
 * viewer only changes the `viewer` block on the response.
 */
import { Router } from 'express';
import { asyncHandler } from '../../shared/http/index.js';
import { validate } from '../../middleware/validate.js';
import { optionalAuth } from '../../middleware/auth.js';
import { usersController } from './users.controller.js';
import { userIdParam } from './users.schema.js';

const router = Router();

router.get('/:id', optionalAuth, validate({ params: userIdParam }), asyncHandler(usersController.publicProfile));

export default router;
