/**
 * The mute switches.
 *
 * Every type is on until someone turns it off, so the response is built from the full
 * list of types with the stored rows laid over it — and a new notification type needs
 * no backfill for every account in the product.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { NOTIFICATION_TYPES } from '../../../domain/constants/notification.js';

export function makeGetNotificationPreferences({ notificationRepository }) {
  return withDomainErrors(async function getNotificationPreferences({ userId }) {
    const rows = await notificationRepository.getPreferences(userId);
    const stored = new Map(rows.map((r) => [r.type, r]));
    return NOTIFICATION_TYPES.map((type) => ({
      type,
      inApp: stored.get(type)?.in_app ?? true,
      push: stored.get(type)?.push ?? true,
    }));
  });
}

export function makeSetNotificationPreference({ notificationRepository }) {
  return withDomainErrors(async function setNotificationPreference({ userId, type, inApp, push }) {
    const row = await notificationRepository.setPreference({
      userId,
      type,
      inApp: inApp ?? null,
      push: push ?? null,
    });
    return { type: row.type, inApp: row.in_app, push: row.push };
  });
}
