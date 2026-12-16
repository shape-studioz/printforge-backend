/**
 * `/v1/auth`.
 *
 * Every credential endpoint carries two limits: one keyed by caller (IP or user) and
 * one keyed by the email being tried. Without the second, an attacker rotating IPs
 * walks a single account's password space unthrottled.
 *
 * The middleware arrives as an argument rather than an import. A route file is an
 * adapter; `infrastructure/` is what wires express together, and an adapter reaching
 * upward for it would invert the dependency rule for the sake of five characters.
 */
import { Router } from 'express';
import * as validator from '../validators/auth.validator.js';

export function makeAuthRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, limiters } = middleware;
  const router = Router();

  const perEmailLogin = limiters.perField({ windowMs: 15 * 60_000, limit: 10, name: 'login-email', field: 'email' });
  const perEmailReset = limiters.perField({ windowMs: 60 * 60_000, limit: 5, name: 'reset-email', field: 'email' });

  router.post(
    '/register',
    limiters.signup,
    validate({ body: validator.registerBody }),
    callback(controllers.register),
  );
  router.post(
    '/login',
    limiters.auth,
    perEmailLogin,
    validate({ body: validator.loginBody }),
    callback(controllers.login),
  );
  router.post('/google', limiters.auth, validate({ body: validator.googleBody }), callback(controllers.google));

  router.post('/refresh', validate({ body: validator.refreshBody }), callback(controllers.refresh));
  router.post('/logout', validate({ body: validator.logoutBody }), callback(controllers.logout));
  router.post('/logout-all', requireAuth, callback(controllers.logoutAll));
  router.get('/sessions', requireAuth, callback(controllers.sessions));

  router.post(
    '/forgot-password',
    limiters.signup,
    perEmailReset,
    validate({ body: validator.forgotPasswordBody }),
    callback(controllers.forgotPassword),
  );
  router.post(
    '/reset-password',
    limiters.auth,
    validate({ body: validator.resetPasswordBody }),
    callback(controllers.resetPassword),
  );
  router.post(
    '/change-password',
    requireAuth,
    limiters.auth,
    validate({ body: validator.changePasswordBody }),
    callback(controllers.changePassword),
  );

  router.post(
    '/verify-email',
    limiters.auth,
    validate({ body: validator.verifyEmailBody }),
    callback(controllers.verifyEmail),
  );
  router.post('/resend-verification', requireAuth, limiters.signup, callback(controllers.resendVerification));

  return router;
}
