/** The badge: unread messages across every conversation. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeCountUnread({ conversationRepository }) {
  return withDomainErrors(async function countUnread({ userId }) {
    return { unread: await conversationRepository.countUnread(userId) };
  });
}
