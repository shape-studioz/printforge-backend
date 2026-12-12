/**
 * Authentication rules.
 *
 * Three things here are deliberate and easy to undo by accident:
 *
 * 1. **No account enumeration.** A wrong email and a wrong password give the identical
 *    error, and `forgot-password` answers 204 whether or not the address exists. The
 *    password check also runs against a decoy hash for unknown emails so the response
 *    time does not give the answer away either.
 * 2. **Refresh rotation with reuse detection.** Every refresh issues a new token and
 *    revokes the old one. Presenting an already-revoked token means it was stolen and
 *    replayed, so the whole session is revoked and the user has to sign in again.
 * 3. **Changing a password signs out every other device**, which is the only thing that
 *    makes "someone has my account" recoverable.
 */
import { OAuth2Client } from 'google-auth-library';
import { authDb } from './auth.db.js';
import { serialiseUser, serialiseSession } from './auth.schema.js';
import { hashPassword, verifyPassword, needsRehash } from '../../shared/security/password.js';
import {
  signAccessToken,
  createRefreshToken,
  createSingleUseToken,
  hashToken,
  expiryFrom,
  ttlToMs,
} from '../../shared/security/tokens.js';
import {
  UnauthorizedError,
  ConflictError,
  NotFoundError,
  BadRequestError,
  ForbiddenError,
} from '../../shared/errors/index.js';
import { withTransaction } from '../../db/pool.js';
import { recordAudit, AuditAction } from '../../shared/audit/index.js';
import { sendVerificationEmail, sendPasswordResetEmail, sendPasswordChangedEmail } from '../../shared/mail/index.js';
import { createLogger } from '../../shared/logger/index.js';
import config from '../../config/index.js';

const log = createLogger('auth');

const EMAIL_VERIFY_TTL = '24h';
const PASSWORD_RESET_TTL = '1h';

/** One error for every credential failure, so the response cannot be used to probe. */
function invalidCredentials() {
  return new UnauthorizedError('That email and password do not match.', 'INVALID_CREDENTIALS');
}

export function makeAuthService({ db = authDb, mail = { sendVerificationEmail, sendPasswordResetEmail, sendPasswordChangedEmail } } = {}) {
  const googleClient = config.auth.googleClientIds.length ? new OAuth2Client() : null;

  /** Opens a session for a device and issues its first refresh token. */
  async function issueSession({ user, req, deviceName, appVersion }) {
    const expiresAt = expiryFrom(config.auth.refreshTtl);

    return withTransaction(async () => {
      const session = await db.createSession({
        userId: user.id,
        expiresAt,
        userAgent: req?.get?.('user-agent') ?? null,
        ip: req?.ip ?? null,
        deviceName: deviceName ?? null,
        appVersion: appVersion ?? req?.get?.('x-app-version') ?? null,
      });

      const refresh = createRefreshToken();
      await db.createRefreshToken({
        sessionId: session.id,
        userId: user.id,
        tokenHash: refresh.hash,
        expiresAt,
      });

      return {
        accessToken: signAccessToken({ userId: user.id, role: user.role, sessionId: session.id }),
        refreshToken: refresh.token,
        tokenType: 'Bearer',
        expiresInSeconds: Math.floor(ttlToMs(config.auth.accessTtl) / 1000),
        refreshExpiresAt: session.expires_at,
      };
    });
  }

  /** A display name becomes a unique handle; collisions get a numeric suffix. */
  async function deriveUsername(displayName, email) {
    const base =
      displayName
        .toLowerCase()
        .replace(/[^a-z0-9_.]+/g, '')
        .slice(0, 24) || email.split('@')[0].replace(/[^a-z0-9_.]+/g, '').slice(0, 24);

    const seed = base.length >= 3 ? base : `maker${base}`;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const candidate = attempt === 0 ? seed : `${seed}${Math.floor(1000 + Math.random() * 9000)}`;
      if (!(await db.usernameTaken(candidate))) return candidate.slice(0, 30);
    }
    // Astronomically unlikely; the unique constraint is still the real guard.
    return `maker${Date.now().toString(36)}`.slice(0, 30);
  }

  async function issueEmailVerification(user, req) {
    const { token, hash } = createSingleUseToken();
    await db.consumeOutstandingTokens(user.id, 'email_verify');
    await db.createAuthToken({
      userId: user.id,
      type: 'email_verify',
      tokenHash: hash,
      expiresAt: expiryFrom(EMAIL_VERIFY_TTL),
      ip: req?.ip ?? null,
    });
    await mail.sendVerificationEmail({ to: user.email, displayName: user.display_name, token });
  }

  return {
    async register({ email, password, displayName, username, mobile, deviceName, appVersion }, req) {
      const existing = await db.findUserByEmail(email);
      if (existing) {
        // The one place enumeration is unavoidable — you cannot let two accounts share an
        // address, and silently signing them in would be worse. Audited so a scripted
        // probe is visible.
        await recordAudit({ action: AuditAction.REGISTERED, outcome: 'failure', data: { reason: 'email_taken' }, req });
        throw new ConflictError('An account already uses that email. Sign in instead.', 'EMAIL_TAKEN');
      }

      if (username && (await db.usernameTaken(username))) {
        throw new ConflictError('That username is taken.', 'USERNAME_TAKEN');
      }

      const passwordHash = await hashPassword(password);

      const { user, tokens } = await withTransaction(async () => {
        const created = await db.createUser({
          email,
          passwordHash,
          displayName,
          username: username ?? (await deriveUsername(displayName, email)),
          mobile,
        });
        const issued = await issueSession({ user: created, req, deviceName, appVersion });
        return { user: created, tokens: issued };
      });

      await issueEmailVerification(user, req).catch((err) => {
        // A mail failure must not fail the signup — the account exists and the person
        // can ask for another verification mail.
        log.error({ err, userId: user.id }, 'could not send the verification email');
      });

      await recordAudit({ action: AuditAction.REGISTERED, actorId: user.id, entityType: 'user', entityId: user.id, req });

      return { user: serialiseUser(user), tokens };
    },

    async login({ email, password, deviceName, appVersion }, req) {
      const user = await db.findUserByEmail(email);

      // Runs even when there is no user: `verifyPassword` burns the same time against a
      // decoy, so timing does not reveal whether the address exists.
      const matches = await verifyPassword(user?.password_hash ?? null, password);

      if (!user || !matches) {
        await recordAudit({
          action: AuditAction.LOGIN_FAILED,
          actorId: user?.id ?? null,
          outcome: 'failure',
          data: { emailTried: email, reason: user ? 'bad_password' : 'no_account' },
          req,
        });
        throw invalidCredentials();
      }

      if (user.status === 'suspended') {
        await recordAudit({ action: AuditAction.LOGIN_FAILED, actorId: user.id, outcome: 'denied', data: { reason: 'suspended' }, req });
        throw new ForbiddenError('This account is suspended. Contact support.', 'ACCOUNT_SUSPENDED');
      }

      // An old hash gets quietly upgraded on a successful sign-in — the only moment the
      // plaintext is available to rehash with.
      if (needsRehash(user.password_hash)) {
        await db.setPasswordHash(user.id, await hashPassword(password)).catch((err) => {
          log.warn({ err, userId: user.id }, 'password rehash failed');
        });
      }

      const tokens = await issueSession({ user, req, deviceName, appVersion });
      await db.touchLastSeen(user.id);
      await recordAudit({ action: AuditAction.LOGIN_SUCCEEDED, actorId: user.id, entityType: 'user', entityId: user.id, req });

      return { user: serialiseUser(user), tokens };
    },

    /**
     * Google sign-in. Three cases: known Google user, known email that signed up with a
     * password (link the identities rather than refusing), or brand new.
     */
    async googleSignIn({ idToken, deviceName, appVersion }, req) {
      if (!googleClient) {
        throw new BadRequestError('Google sign-in is not configured on this server.', 'GOOGLE_NOT_CONFIGURED');
      }

      let payload;
      try {
        const ticket = await googleClient.verifyIdToken({ idToken, audience: config.auth.googleClientIds });
        payload = ticket.getPayload();
      } catch (err) {
        log.warn({ err }, 'google id token rejected');
        throw new UnauthorizedError('That Google sign-in could not be verified.', 'GOOGLE_TOKEN_INVALID');
      }

      if (!payload?.email || !payload.email_verified) {
        throw new UnauthorizedError('That Google account has no verified email.', 'GOOGLE_EMAIL_UNVERIFIED');
      }

      const email = payload.email.toLowerCase();
      let user = await db.findUserByGoogleSub(payload.sub);
      let isNewUser = false;

      if (!user) {
        const byEmail = await db.findUserByEmail(email);
        if (byEmail) {
          // Same person, second sign-in method. Refusing here is how you get support
          // tickets from people locked out of their own account.
          user = await db.linkGoogleSub({ userId: byEmail.id, googleSub: payload.sub, photoUrl: payload.picture });
        } else {
          const displayName = payload.name?.trim() || email.split('@')[0];
          user = await db.createUser({
            email,
            googleSub: payload.sub,
            displayName,
            username: await deriveUsername(displayName, email),
            photoUrl: payload.picture ?? null,
            emailVerifiedAt: new Date(),
          });
          isNewUser = true;
        }
      }

      if (user.status === 'suspended') throw new ForbiddenError('This account is suspended.', 'ACCOUNT_SUSPENDED');

      const tokens = await issueSession({ user, req, deviceName, appVersion });
      await db.touchLastSeen(user.id);
      await recordAudit({
        action: AuditAction.GOOGLE_SIGN_IN,
        actorId: user.id,
        entityType: 'user',
        entityId: user.id,
        data: { isNewUser },
        req,
      });

      return { user: serialiseUser(user), tokens, isNewUser };
    },

    /**
     * Rotate: consume the presented token and issue its replacement, in one transaction,
     * so a crash in between cannot leave two live tokens or none.
     *
     * A token that is already used or revoked coming back is a replay — the token was
     * copied off the device — so the whole session dies rather than just that row.
     */
    async refresh({ refreshToken }, req) {
      const presented = await db.findRefreshToken(hashToken(refreshToken));

      if (!presented) throw new UnauthorizedError('That refresh token is not valid.', 'REFRESH_INVALID');

      if (presented.used_at || presented.revoked_at) {
        const killed = await db.revokeSession(presented.session_id, 'reuse_detected');
        await recordAudit({
          action: AuditAction.TOKEN_REUSE_DETECTED,
          actorId: presented.user_id,
          entityType: 'session',
          entityId: presented.session_id,
          outcome: 'denied',
          data: { alreadyUsed: Boolean(presented.used_at), sessionsRevoked: killed },
          req,
        });
        log.warn({ userId: presented.user_id, sessionId: presented.session_id }, 'refresh token reuse detected');
        throw new UnauthorizedError('That session was ended for security. Sign in again.', 'REFRESH_REUSED');
      }

      if (presented.session_revoked_at) {
        throw new UnauthorizedError('That session was signed out.', 'SESSION_REVOKED');
      }
      if (new Date(presented.expires_at) <= new Date()) {
        throw new UnauthorizedError('That session has expired. Sign in again.', 'REFRESH_EXPIRED');
      }
      if (presented.user_status !== 'active') {
        throw new ForbiddenError('This account is not active.', 'ACCOUNT_INACTIVE');
      }

      const expiresAt = expiryFrom(config.auth.refreshTtl);

      const issued = await withTransaction(async () => {
        const next = createRefreshToken();
        const created = await db.createRefreshToken({
          sessionId: presented.session_id,
          userId: presented.user_id,
          tokenHash: next.hash,
          expiresAt,
        });

        // The guarded UPDATE is the lock: two requests racing with the same token mean
        // only one matches, and the loser is correctly treated as a replay next time.
        const consumed = await db.consumeRefreshToken({ tokenId: presented.id, replacedById: created.id });
        if (!consumed) throw new UnauthorizedError('That refresh token is no longer valid.', 'REFRESH_INVALID');

        const session = await db.touchSession({
          sessionId: presented.session_id,
          ip: req?.ip ?? null,
          userAgent: req?.get?.('user-agent') ?? null,
          expiresAt,
        });
        if (!session) throw new UnauthorizedError('That session was signed out.', 'SESSION_REVOKED');

        return { token: next.token, expiresAt: session.expires_at };
      });

      const user = await db.findUserById(presented.user_id);
      await recordAudit({
        action: AuditAction.TOKEN_REFRESHED,
        actorId: user.id,
        entityType: 'session',
        entityId: presented.session_id,
        req,
      });

      return {
        tokens: {
          accessToken: signAccessToken({ userId: user.id, role: user.role, sessionId: presented.session_id }),
          refreshToken: issued.token,
          tokenType: 'Bearer',
          expiresInSeconds: Math.floor(ttlToMs(config.auth.accessTtl) / 1000),
          refreshExpiresAt: issued.expiresAt,
        },
      };
    },

    async logout({ refreshToken, sessionId }, req) {
      if (refreshToken) {
        const token = await db.findRefreshToken(hashToken(refreshToken));
        if (token) await db.revokeSession(token.session_id, 'logout');
        await recordAudit({ action: AuditAction.LOGGED_OUT, actorId: token?.user_id ?? null, req });
        return;
      }
      if (sessionId) {
        await db.revokeSession(sessionId, 'logout');
        await recordAudit({ action: AuditAction.LOGGED_OUT, actorId: req?.user?.id ?? null, entityId: sessionId, req });
      }
    },

    async logoutAll({ userId, exceptSessionId = null }, req) {
      const count = await db.revokeAllForUser(userId, 'logout_all', exceptSessionId);
      await recordAudit({ action: AuditAction.LOGGED_OUT_ALL, actorId: userId, data: { sessionsRevoked: count }, req });
      return { sessionsRevoked: count };
    },

    async listSessions(userId) {
      const rows = await db.listSessions(userId);
      return rows.map(serialiseSession);
    },

    /**
     * Always resolves, whether or not the address is registered. The caller returns 204
     * either way — a different answer for a known address is a user-enumeration oracle.
     */
    async requestPasswordReset({ email }, req) {
      const user = await db.findUserByEmail(email);

      await recordAudit({
        action: AuditAction.PASSWORD_RESET_REQUESTED,
        actorId: user?.id ?? null,
        outcome: user ? 'success' : 'failure',
        data: { emailTried: email, known: Boolean(user) },
        req,
      });

      if (!user) return;

      const { token, hash } = createSingleUseToken();
      await db.consumeOutstandingTokens(user.id, 'password_reset');
      await db.createAuthToken({
        userId: user.id,
        type: 'password_reset',
        tokenHash: hash,
        expiresAt: expiryFrom(PASSWORD_RESET_TTL),
        ip: req?.ip ?? null,
      });

      await mail.sendPasswordResetEmail({ to: user.email, displayName: user.display_name, token }).catch((err) => {
        log.error({ err, userId: user.id }, 'could not send the password reset email');
      });
    },

    async resetPassword({ token, password }, req) {
      const record = await db.findAuthToken({ type: 'password_reset', tokenHash: hashToken(token) });
      if (!record) throw new BadRequestError('That reset link is not valid.', 'RESET_TOKEN_INVALID');
      if (record.consumed_at) throw new BadRequestError('That reset link was already used.', 'RESET_TOKEN_USED');
      if (new Date(record.expires_at) <= new Date()) {
        throw new BadRequestError('That reset link has expired. Ask for a new one.', 'RESET_TOKEN_EXPIRED');
      }

      const user = await db.findUserById(record.user_id);
      if (!user) throw new NotFoundError('Account');

      await withTransaction(async () => {
        // The consume is the lock: if two requests race, only one UPDATE matches.
        const consumed = await db.consumeAuthToken(record.id);
        if (!consumed) throw new BadRequestError('That reset link was already used.', 'RESET_TOKEN_USED');

        await db.setPasswordHash(user.id, await hashPassword(password));
        // A reset is the recovery path from a compromise, so every existing session dies.
        await db.revokeAllForUser(user.id, 'password_reset');
      });

      await recordAudit({ action: AuditAction.PASSWORD_RESET_COMPLETED, actorId: user.id, entityType: 'user', entityId: user.id, req });
      await mail.sendPasswordChangedEmail({ to: user.email, displayName: user.display_name }).catch(() => {});
    },

    async changePassword({ userId, sessionId, currentPassword, newPassword }, req) {
      const user = await db.findUserByEmail((await db.findUserById(userId))?.email);
      if (!user) throw new NotFoundError('Account');

      if (!user.password_hash) {
        throw new BadRequestError(
          'This account signs in with Google. Set a password from the reset flow first.',
          'NO_PASSWORD_SET',
        );
      }

      const matches = await verifyPassword(user.password_hash, currentPassword);
      if (!matches) {
        await recordAudit({ action: AuditAction.PASSWORD_CHANGED, actorId: userId, outcome: 'failure', req });
        throw new UnauthorizedError('Your current password is not correct.', 'INVALID_CREDENTIALS');
      }

      await withTransaction(async () => {
        await db.setPasswordHash(userId, await hashPassword(newPassword));
        // Every device except the one making the change — a password change is how you
        // kick out whoever else is signed in.
        await db.revokeAllForUser(userId, 'password_changed', sessionId);
      });

      await recordAudit({ action: AuditAction.PASSWORD_CHANGED, actorId: userId, entityType: 'user', entityId: userId, req });
      await mail.sendPasswordChangedEmail({ to: user.email, displayName: user.display_name }).catch(() => {});
    },

    async verifyEmail({ token }, req) {
      const record = await db.findAuthToken({ type: 'email_verify', tokenHash: hashToken(token) });
      if (!record) throw new BadRequestError('That verification link is not valid.', 'VERIFY_TOKEN_INVALID');
      if (record.consumed_at) throw new BadRequestError('That address is already verified.', 'VERIFY_TOKEN_USED');
      if (new Date(record.expires_at) <= new Date()) {
        throw new BadRequestError('That verification link has expired.', 'VERIFY_TOKEN_EXPIRED');
      }

      const user = await withTransaction(async () => {
        const consumed = await db.consumeAuthToken(record.id);
        if (!consumed) throw new BadRequestError('That address is already verified.', 'VERIFY_TOKEN_USED');
        return db.markEmailVerified(record.user_id);
      });

      await recordAudit({ action: AuditAction.EMAIL_VERIFIED, actorId: user.id, entityType: 'user', entityId: user.id, req });
      return serialiseUser(user);
    },

    async resendVerification({ userId }, req) {
      const user = await db.findUserById(userId);
      if (!user) throw new NotFoundError('Account');
      if (user.email_verified_at) return;
      await issueEmailVerification(user, req);
    },
  };
}

export const authService = makeAuthService();
