/**
 * The auth group's composition root.
 *
 * Salesmate's Node services do exactly this: the `use-cases/index.js` is where the
 * dependencies are injected once and the rest of the app imports ready-to-call
 * functions. Nothing below this file knows where a repository came from, and nothing
 * above it knows a use case had dependencies at all.
 *
 * Note the two inner use cases — `issueSession`, `allocateUsername`,
 * `issueEmailVerification` — being built first and then handed to the ones that need
 * them. A use case may depend on another use case; it may never depend on an adapter.
 */
import { makeIssueSession } from './issue-session.js';
import { makeAllocateUsername } from './allocate-username.js';
import { makeIssueEmailVerification } from './issue-email-verification.js';
import { makeRegisterUser } from './register-user.js';
import { makeLoginUser } from './login-user.js';
import { makeSignInWithGoogle } from './sign-in-with-google.js';
import { makeRefreshSession } from './refresh-session.js';
import { makeLogout } from './logout.js';
import { makeLogoutAll } from './logout-all.js';
import { makeListSessions } from './list-sessions.js';
import { makeRequestPasswordReset } from './request-password-reset.js';
import { makeResetPassword } from './reset-password.js';
import { makeChangePassword } from './change-password.js';
import { makeVerifyEmail } from './verify-email.js';
import { makeResendVerification } from './resend-verification.js';

export function makeAuthUseCases({
  userRepository,
  sessionRepository,
  auditRepository,
  passwordService,
  tokenService,
  mailer,
  clock,
  transaction,
  googleIdentity,
  logger,
}) {
  const issueSession = makeIssueSession({ sessionRepository, tokenService, transaction });
  const allocateUsername = makeAllocateUsername({ userRepository });
  const issueEmailVerification = makeIssueEmailVerification({
    sessionRepository,
    tokenService,
    mailer,
    clock,
  });

  return {
    issueSession,
    allocateUsername,
    issueEmailVerification,

    registerUser: makeRegisterUser({
      userRepository,
      auditRepository,
      passwordService,
      transaction,
      issueSession,
      allocateUsername,
      issueEmailVerification,
      logger,
    }),
    loginUser: makeLoginUser({ userRepository, auditRepository, passwordService, issueSession, logger }),
    signInWithGoogle: makeSignInWithGoogle({
      userRepository,
      auditRepository,
      googleIdentity,
      issueSession,
      allocateUsername,
      clock,
    }),
    refreshSession: makeRefreshSession({
      userRepository,
      sessionRepository,
      auditRepository,
      tokenService,
      transaction,
      clock,
      logger,
    }),
    logout: makeLogout({ sessionRepository, auditRepository, tokenService }),
    logoutAll: makeLogoutAll({ sessionRepository, auditRepository }),
    listSessions: makeListSessions({ sessionRepository }),
    requestPasswordReset: makeRequestPasswordReset({
      userRepository,
      sessionRepository,
      auditRepository,
      tokenService,
      mailer,
      clock,
      logger,
    }),
    resetPassword: makeResetPassword({
      userRepository,
      sessionRepository,
      auditRepository,
      passwordService,
      tokenService,
      transaction,
      mailer,
      clock,
    }),
    changePassword: makeChangePassword({
      userRepository,
      sessionRepository,
      auditRepository,
      passwordService,
      transaction,
      mailer,
    }),
    verifyEmail: makeVerifyEmail({
      userRepository,
      sessionRepository,
      auditRepository,
      tokenService,
      transaction,
      clock,
    }),
    resendVerification: makeResendVerification({ userRepository, issueEmailVerification }),
  };
}
