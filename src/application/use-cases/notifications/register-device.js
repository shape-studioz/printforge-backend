/**
 * Register this install for push, and unregister it on sign-out.
 *
 * The token is the key, so signing in on a phone that was signed into another account
 * moves the row rather than adding one. Not doing that is how somebody's ex-colleague
 * keeps getting their messages.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeRegisterDevice({ notificationRepository }) {
  return withDomainErrors(async function registerDevice({ userId, token, platform, appVersion, locale }) {
    const row = await notificationRepository.registerDevice({
      token,
      userId,
      platform,
      appVersion,
      locale,
    });
    return { token: row.token, platform: row.platform };
  });
}

export function makeUnregisterDevice({ notificationRepository }) {
  return withDomainErrors(async function unregisterDevice({ userId, token }) {
    await notificationRepository.removeDevice({ token, userId });
    return { token, registered: false };
  });
}
