/** The inbox: most recent activity first, each row carrying its unread count. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { conversationMapper } from '../../mappers/index.js';

export function makeListConversations({ conversationRepository }) {
  return withDomainErrors(async function listConversations({ userId, limit = 20, cursor = null }) {
    const rows = await conversationRepository.listForUser({ userId, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      lastMessageAt: row.last_message_at ?? row.created_at,
      id: row.id,
    }));
    return {
      items: items.map((row) => conversationMapper.toApiConversation(row, { viewerId: userId })),
      nextCursor,
    };
  });
}
