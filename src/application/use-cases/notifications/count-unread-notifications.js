/** The tab badge. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeCountUnreadNotifications({ notificationRepository }) {
  return withDomainErrors(async function countUnreadNotifications({ userId }) {
    return { unread: await notificationRepository.countUnread(userId) };
  });
}
