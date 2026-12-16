/**
 * Take a message back.
 *
 * Soft delete with the body blanked: the row stays so the thread keeps its order and
 * its read markers still point somewhere, and the client renders a tombstone. Hard
 * deleting would renumber nothing and break everything that referenced it.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertCanDeleteMessage } from '../../../domain/entities/message.entity.js';
import { RealtimeEvent } from '../../../domain/constants/conversation.js';
import { conversationMapper } from '../../mappers/index.js';

export function makeDeleteMessage({ conversationRepository, realtime, removeEntityMedia, logger }) {
  return withDomainErrors(async function deleteMessage({ messageId, userId }) {
    const row = await conversationRepository.findMessageById(messageId);
    if (!row || row.deleted_at) throw new NotFoundError('Message');

    assertCanDeleteMessage({ message: conversationMapper.toDomainMessage(row), userId });

    const deleted = await conversationRepository.softDeleteMessage(messageId);
    if (!deleted) throw new NotFoundError('Message');

    await removeEntityMedia({ entityType: 'message', entityId: messageId });

    try {
      realtime.emitToConversation(row.conversation_id, RealtimeEvent.MESSAGE_DELETED, {
        conversationId: row.conversation_id,
        messageId,
      });
    } catch (err) {
      logger?.warn?.({ err, messageId }, 'realtime delete push failed');
    }

    return { messageId, conversationId: row.conversation_id };
  });
}
