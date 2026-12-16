/**
 * Test fixtures. Each run uses its own email namespace so repeated runs never collide,
 * and `cleanupTestUsers` removes only what the run created.
 */
import { query } from '../../src/adapters/service-providers/postgres/pool.js';

export const TEST_EMAIL_DOMAIN = 'printforge-test.invalid';

export function testEmail(local = 'user') {
  return `${local}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@${TEST_EMAIL_DOMAIN}`;
}

export async function cleanupTestUsers() {
  // Sessions, refresh tokens and auth tokens all cascade from users.
  await query(`DELETE FROM public.users WHERE email LIKE $1`, [`%@${TEST_EMAIL_DOMAIN}`]);
  await query(`DELETE FROM public.audit_logs WHERE data->>'emailTried' LIKE $1`, [`%@${TEST_EMAIL_DOMAIN}`]);
}

export async function userByEmail(email) {
  const { rows } = await query('SELECT * FROM public.users WHERE email = $1', [email]);
  return rows[0] ?? null;
}

export async function sessionCount(userId) {
  const { rows } = await query(
    `SELECT COUNT(*)::INTEGER AS live FROM public.user_sessions WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );
  return rows[0].live;
}

/**
 * Promote a test account.
 *
 * Roles are assigned out of band in production too — there is no endpoint that makes
 * someone a moderator, because an endpoint that can is an endpoint worth attacking.
 */
export async function setRole(userId, role) {
  await query('UPDATE public.users SET role = $2 WHERE id = $1', [userId, role]);
}
