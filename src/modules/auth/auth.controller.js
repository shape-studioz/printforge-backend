/**
 * HTTP in, HTTP out.
 *
 * `forgot-password` and `resend-verification` answer 204 unconditionally: the response
 * must not differ between a registered and an unregistered address, or it becomes a way
 * to test which emails have accounts.
 */
import { authService } from './auth.service.js';
import { ok, created, noContent } from '../../shared/http/index.js';

export const authController = {
  async register(req, res) {
    const result = await authService.register(req.body, req);
    return created(res, result);
  },

  async login(req, res) {
    return ok(res, await authService.login(req.body, req));
  },

  async google(req, res) {
    return ok(res, await authService.googleSignIn(req.body, req));
  },

  async refresh(req, res) {
    return ok(res, await authService.refresh(req.body, req));
  },

  async logout(req, res) {
    await authService.logout({ refreshToken: req.body?.refreshToken, sessionId: req.user?.sessionId }, req);
    return noContent(res);
  },

  async logoutAll(req, res) {
    return ok(res, await authService.logoutAll({ userId: req.user.id }, req));
  },

  async sessions(req, res) {
    return ok(res, await authService.listSessions(req.user.id));
  },

  async forgotPassword(req, res) {
    await authService.requestPasswordReset(req.body, req);
    return noContent(res);
  },

  async resetPassword(req, res) {
    await authService.resetPassword(req.body, req);
    return noContent(res);
  },

  async changePassword(req, res) {
    await authService.changePassword(
      {
        userId: req.user.id,
        sessionId: req.user.sessionId,
        currentPassword: req.body.currentPassword,
        newPassword: req.body.newPassword,
      },
      req,
    );
    return noContent(res);
  },

  async verifyEmail(req, res) {
    return ok(res, await authService.verifyEmail(req.body, req));
  },

  async resendVerification(req, res) {
    await authService.resendVerification({ userId: req.user.id }, req);
    return noContent(res);
  },
};
