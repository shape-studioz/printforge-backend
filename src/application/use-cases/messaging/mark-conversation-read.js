/**
 * Move a read marker forward.
 *
 * The repository clamps it with `GREATEST`, so a receipt that arrives late cannot
 * un-read messages that have since been seen — the one bug in read state that users
 * notice immediately and report as "it keeps going bold again".
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertParticipant } from '../../../domain/entities/conversation.entity.js';
import { RealtimeEvent } from '../../../domain/constants/conversation.js';

export function makeMarkConversationRead({ conversationRepository, realtime, logger }) {
  return withDomainErrors(async function markConversationRead({ conversationId, userId, upToMessageId = null }) {
    const participant = await conversationRepository.getParticipant({ conversationId, userId });
    assertParticipant({ participant });

    const marker = await conversationRepository.markRead({
      conversationId,
      userId,
      messageId: upToMessageId,
    });

    try {
      realtime.emitToConversation(conversationId, RealtimeEvent.MESSAGE_READ, {
        conversationId,
        userId,
        lastReadMessageId: marker?.last_read_message_id ?? upToMessageId,
        lastReadAt: marker?.last_read_at ?? null,
      });
    } catch (err) {
      logger?.warn?.({ err, conversationId }, 'realtime read receipt failed');
    }

    return {
      conversationId,
      lastReadMessageId: marker?.last_read_message_id ?? null,
      lastReadAt: marker?.last_read_at ?? null,
      unread: 0,
    };
  });
}
