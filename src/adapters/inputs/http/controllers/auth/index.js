/**
 * `/v1/auth` controllers.
 *
 * Each one takes a framework-agnostic `httpRequest` and returns `{ statusCode, body }`.
 * No express, no `res`, no rules — the rules are one layer in, and a controller that
 * starts making decisions is a controller that is about to be duplicated by the cron
 * that needs the same behaviour.
 *
 * `forgot-password` and `resend-verification` answer 204 unconditionally: the response
 * must not differ between a registered and an unregistered address, or it becomes a way
 * to test which emails have accounts.
 */
import { ok, created, noContent } from '../../format-response.js';

export function makeAuthControllers({ useCases }) {
  return {
    register: async (httpRequest) => created(await useCases.registerUser(httpRequest.body, httpRequest.context)),

    login: async (httpRequest) => ok(await useCases.loginUser(httpRequest.body, httpRequest.context)),

    google: async (httpRequest) => ok(await useCases.signInWithGoogle(httpRequest.body, httpRequest.context)),

    refresh: async (httpRequest) => ok(await useCases.refreshSession(httpRequest.body, httpRequest.context)),

    logout: async (httpRequest) => {
      await useCases.logout(
        { refreshToken: httpRequest.body?.refreshToken, sessionId: httpRequest.user?.sessionId },
        httpRequest.context,
      );
      return noContent();
    },

    logoutAll: async (httpRequest) =>
      ok(await useCases.logoutAll({ userId: httpRequest.user.id }, httpRequest.context)),

    sessions: async (httpRequest) => ok(await useCases.listSessions({ userId: httpRequest.user.id })),

    forgotPassword: async (httpRequest) => {
      await useCases.requestPasswordReset(httpRequest.body, httpRequest.context);
      return noContent();
    },

    resetPassword: async (httpRequest) => {
      await useCases.resetPassword(httpRequest.body, httpRequest.context);
      return noContent();
    },

    changePassword: async (httpRequest) => {
      await useCases.changePassword(
        {
          userId: httpRequest.user.id,
          sessionId: httpRequest.user.sessionId,
          currentPassword: httpRequest.body.currentPassword,
          newPassword: httpRequest.body.newPassword,
        },
        httpRequest.context,
      );
      return noContent();
    },

    verifyEmail: async (httpRequest) => ok(await useCases.verifyEmail(httpRequest.body, httpRequest.context)),

    resendVerification: async (httpRequest) => {
      await useCases.resendVerification({ userId: httpRequest.user.id }, httpRequest.context);
      return noContent();
    },
  };
}
