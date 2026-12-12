/**
 * Who is calling.
 *
 * `requireAuth` — 401 unless there is a valid access token for a live session.
 * `optionalAuth` — attaches the user when there is one, never rejects. Used by public
 *   reads that still want viewer state (did *I* like this post?).
 * `requireRole` — admin/moderator gates.
 *
 * The session row is checked on every request, not just the signature: that is what
 * makes "sign out of all devices" and account suspension take effect immediately rather
 * than whenever the 15-minute access token happens to expire.
 */
import { verifyAccessToken } from '../shared/security/tokens.js';
import { UnauthorizedError, ForbiddenError } from '../shared/errors/index.js';
import { queryOne } from '../db/pool.js';

function bearerToken(req) {
  const header = req.get('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (!/^bearer$/i.test(scheme ?? '') || !token) return null;
  return token.trim();
}

async function loadPrincipal(token) {
  const payload = verifyAccessToken(token);

  const row = await queryOne(
    `SELECT u.id,
            u.email,
            u.display_name,
            u.username,
            u.role,
            u.status,
            u.onboarding_completed_at,
            s.id            AS session_id,
            s.revoked_at    AS session_revoked_at,
            s.expires_at    AS session_expires_at
       FROM public.users u
       JOIN public.user_sessions s ON s.user_id = u.id AND s.id = $2
      WHERE u.id = $1`,
    [payload.sub, payload.sid],
  );

  if (!row) throw new UnauthorizedError('That session no longer exists. Sign in again.', 'SESSION_NOT_FOUND');
  if (row.session_revoked_at) throw new UnauthorizedError('That session was signed out.', 'SESSION_REVOKED');
  if (new Date(row.session_expires_at) <= new Date()) {
    throw new UnauthorizedError('That session has expired. Sign in again.', 'SESSION_EXPIRED');
  }
  if (row.status === 'suspended') throw new ForbiddenError('This account is suspended.', 'ACCOUNT_SUSPENDED');
  if (row.status === 'deleted') throw new UnauthorizedError('This account was deleted.', 'ACCOUNT_DELETED');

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

export async function requireAuth(req, res, next) {
  try {
    const token = bearerToken(req);
    if (!token) throw new UnauthorizedError('Sign in to do that.', 'UNAUTHENTICATED');
    req.user = await loadPrincipal(token);
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function optionalAuth(req, res, next) {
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

export function requireRole(...roles) {
  return function roleGate(req, res, next) {
    if (!req.user) return next(new UnauthorizedError('Sign in to do that.', 'UNAUTHENTICATED'));
    if (!roles.includes(req.user.role)) {
      return next(new ForbiddenError('This action needs a different role.', 'INSUFFICIENT_ROLE'));
    }
    return next();
  };
}

/**
 * Most endpoints past signup need a finished profile. Onboarding endpoints themselves
 * must not use this, or a half-signed-up user is locked out of finishing.
 */
export function requireOnboarded(req, res, next) {
  if (!req.user) return next(new UnauthorizedError('Sign in to do that.', 'UNAUTHENTICATED'));
  if (!req.user.onboardingCompleted) {
    return next(new ForbiddenError('Finish setting up your profile first.', 'ONBOARDING_INCOMPLETE'));
  }
  return next();
}
