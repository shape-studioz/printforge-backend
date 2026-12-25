/**
 * A conversation's history, newest first.
 *
 * Backwards is the right direction: a chat opens at the bottom, and paging forward
 * would mean fetching the whole thread to show the last screen of it.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertParticipant } from '../../../domain/entities/conversation.entity.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { conversationMapper } from '../../mappers/index.js';

export function makeListMessages({ conversationRepository, listEntityMedia }) {
  return withDomainErrors(async function listMessages({ conversationId, userId, limit = 50, cursor = null }) {
    const participant = await conversationRepository.getParticipant({ conversationId, userId });
    assertParticipant({ participant });

    const rows = await conversationRepository.listMessages({
      conversationId,
      viewerId: userId,
      limit: limit + 1,
      cursor,
    });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({
      createdAt: row.created_at,
      id: row.id,
    }));

    // Only the media-bearing messages cost a lookup; a wall of text costs none.
    const withMedia = await Promise.all(
      items.map(async (row) =>
        row.kind === 'media'
          ? conversationMapper.toApiMessage(row, {
              viewerId: userId,
              media: await listEntityMedia({ entityType: 'message', entityId: row.id }),
            })
          : conversationMapper.toApiMessage(row, { viewerId: userId }),
      ),
    );

    return { items: withMedia, nextCursor };
  });
}
