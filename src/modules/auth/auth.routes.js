/**
 * `/v1/auth`.
 *
 * Every credential endpoint carries two limits: one keyed by caller (IP or user) and
 * one keyed by the email being tried. Without the second, rotating IPs walks a single
 * account's password space unthrottled.
 */
import { Router } from 'express';
import { asyncHandler } from '../../shared/http/index.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { authLimiter, signupLimiter, perFieldLimiter } from '../../middleware/rateLimit.js';
import { authController } from './auth.controller.js';
import {
  registerBody,
  loginBody,
  googleBody,
  refreshBody,
  logoutBody,
  forgotPasswordBody,
  resetPasswordBody,
  verifyEmailBody,
  changePasswordBody,
} from './auth.schema.js';

const router = Router();

const perEmailLogin = perFieldLimiter({ windowMs: 15 * 60_000, limit: 10, name: 'login-email', field: 'email' });
const perEmailReset = perFieldLimiter({ windowMs: 60 * 60_000, limit: 5, name: 'reset-email', field: 'email' });

router.post('/register', signupLimiter, validate({ body: registerBody }), asyncHandler(authController.register));
router.post('/login', authLimiter, perEmailLogin, validate({ body: loginBody }), asyncHandler(authController.login));
router.post('/google', authLimiter, validate({ body: googleBody }), asyncHandler(authController.google));

router.post('/refresh', validate({ body: refreshBody }), asyncHandler(authController.refresh));
router.post('/logout', validate({ body: logoutBody }), asyncHandler(authController.logout));
router.post('/logout-all', requireAuth, asyncHandler(authController.logoutAll));
router.get('/sessions', requireAuth, asyncHandler(authController.sessions));

router.post(
  '/forgot-password',
  signupLimiter,
  perEmailReset,
  validate({ body: forgotPasswordBody }),
  asyncHandler(authController.forgotPassword),
);
router.post('/reset-password', authLimiter, validate({ body: resetPasswordBody }), asyncHandler(authController.resetPassword));
router.post('/change-password', requireAuth, authLimiter, validate({ body: changePasswordBody }), asyncHandler(authController.changePassword));

router.post('/verify-email', authLimiter, validate({ body: verifyEmailBody }), asyncHandler(authController.verifyEmail));
router.post('/resend-verification', requireAuth, signupLimiter, asyncHandler(authController.resendVerification));

export default router;
