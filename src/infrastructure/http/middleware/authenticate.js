/**
 * Who is calling.
 *
 * `requireAuth` — 401 unless there is a valid access token for a live session.
 * `optionalAuth` — attaches the user when there is one, never rejects. Used by public
 *   reads that still want viewer state (did *I* like this post?).
 * `requireRole` — admin and moderator gates.
 * `requireOnboarded` — a finished profile.
 *
 * The session row is checked on every request, not just the signature: that is what
 * makes "sign out of all devices" and account suspension take effect immediately rather
 * than whenever the 15-minute access token happens to expire.
 *
 * Built as a factory taking the repository and the token service, because the middleware
 * is infrastructure and the ports belong to the application — the arrow points inward.
 */
import { UnauthorizedError, ForbiddenError } from '../../../application/errors/index.js';
import { LAST_SEEN_WRITE_SECONDS, UserStatus } from '../../../domain/constants/user.js';

function bearerToken(req) {
  const header = req.get('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (!/^bearer$/i.test(scheme ?? '') || !token) return null;
  return token.trim();
}

export function makeAuthenticationMiddleware({ userRepository, tokenService, clock }) {
  /**
   * Keeps `last_seen_at` fresh, which is what "online" is counted from. Written at most
   * once per interval, so a busy screen is not a write per request, and never allowed to
   * fail the request it rode in on.
   */
  async function noteSeen(row) {
    const seenAt = row.last_seen_at ? new Date(row.last_seen_at).getTime() : 0;
    if (clock.now().getTime() - seenAt < LAST_SEEN_WRITE_SECONDS * 1000) return;
    await userRepository.touchLastSeen(row.id).catch(() => {});
  }

  async function loadPrincipal(token) {
    const payload = tokenService.verifyAccessToken(token);
    const row = await userRepository.findPrincipal({ userId: payload.sub, sessionId: payload.sid });

    if (!row) throw new UnauthorizedError('That session no longer exists. Sign in again.', 'SESSION_NOT_FOUND');
    if (row.session_revoked_at) throw new UnauthorizedError('That session was signed out.', 'SESSION_REVOKED');
    if (new Date(row.session_expires_at) <= clock.now()) {
      throw new UnauthorizedError('That session has expired. Sign in again.', 'SESSION_EXPIRED');
    }
    if (row.status === UserStatus.SUSPENDED) {
      throw new ForbiddenError('This account is suspended.', 'ACCOUNT_SUSPENDED');
    }
    if (row.status === UserStatus.DELETED) {
      throw new UnauthorizedError('This account was deleted.', 'ACCOUNT_DELETED');
    }

    await noteSeen(row);

    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      username: row.username,
      role: row.role,
      sessionId: row.session_id,
      onboardingCompleted: Boolean(row.onboarding_completed_at),
    };
  }

  async function requireAuth(req, res, next) {
    try {
      const token = bearerToken(req);
      if (!token) throw new UnauthorizedError('Sign in to do that.', 'UNAUTHENTICATED');
      req.user = await loadPrincipal(token);
      return next();
    } catch (err) {
      return next(err);
    }
  }

  async function optionalAuth(req, res, next) {
    const token = bearerToken(req);
    if (!token) return next();
    try {
      req.user = await loadPrincipal(token);
    } catch {
      // A bad or expired token on a public endpoint means "anonymous", not "error".
      req.user = null;
    }
    return next();
  }

  function requireRole(...roles) {
    return function roleGate(req, res, next) {
      if (!req.user) return next(new UnauthorizedError('Sign in to do that.', 'UNAUTHENTICATED'));
      if (!roles.includes(req.user.role)) {
        return next(new ForbiddenError('This action needs a different role.', 'INSUFFICIENT_ROLE'));
      }
      return next();
    };
  }

  /**
   * Most endpoints past signup need a finished profile. The onboarding endpoints
   * themselves must not use this, or a half-signed-up user is locked out of finishing.
   */
  function requireOnboarded(req, res, next) {
    if (!req.user) return next(new UnauthorizedError('Sign in to do that.', 'UNAUTHENTICATED'));
    if (!req.user.onboardingCompleted) {
      return next(new ForbiddenError('Finish setting up your profile first.', 'ONBOARDING_INCOMPLETE'));
    }
    return next();
  }

  return { requireAuth, optionalAuth, requireRole, requireOnboarded };
}
