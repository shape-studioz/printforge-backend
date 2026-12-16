/**
 * Mark some read, or all of them.
 *
 * Scoped to the caller in the SQL itself, not just checked here: a stray id in the list
 * can only ever match a row that is already theirs.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeMarkNotificationsRead({ notificationRepository }) {
  return withDomainErrors(async function markNotificationsRead({ userId, ids = [], all = false }) {
    const marked = all
      ? await notificationRepository.markAllRead(userId)
      : ids.length
        ? await notificationRepository.markRead({ userId, ids })
        : 0;

    return { marked, unread: await notificationRepository.countUnread(userId) };
  });
}
