/**
 * Send a message.
 *
 * Three things have to be true together, so they are one transaction: the row exists,
 * the conversation's `last_message_at` moved, and the sender's own read marker caught
 * up. The third is what stops your own message showing as unread to you.
 *
 * `clientMessageId` makes the whole thing idempotent. A phone that sends, loses the
 * reply and retries gets the message it already sent back, not a second copy — checked
 * here and enforced by a unique index underneath.
 *
 * The realtime push happens *after* the transaction commits, and its failure is
 * swallowed: the message is saved, and a socket nobody is listening on must never turn
 * a successful send into an error.
 */
import { ForbiddenError, NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makeMessage } from '../../../domain/entities/message.entity.js';
import { assertParticipant } from '../../../domain/entities/conversation.entity.js';
import { ConversationType, RealtimeEvent } from '../../../domain/constants/conversation.js';
import { NotificationType } from '../../../domain/constants/notification.js';
import { conversationMapper } from '../../mappers/index.js';

export function makeSendMessage({
  conversationRepository,
  blockRepository,
  transaction,
  realtime,
  attachMedia,
  listEntityMedia,
  notify,
  logger,
}) {
  return withDomainErrors(async function sendMessage({
    conversationId,
    senderId,
    body = '',
    mediaIds = [],
    clientMessageId = null,
  }) {
    const participant = await conversationRepository.getParticipant({ conversationId, userId: senderId });
    assertParticipant({ participant });

    const row = await conversationRepository.findById(conversationId, senderId);
    if (!row) throw new NotFoundError('Conversation');

    // Checked on every send, not only when the thread was opened: a block has to stop a
    // conversation that already exists.
    if (row.type === ConversationType.DIRECT) {
      const otherId = row.direct_key.split(':').find((id) => id !== senderId);
      if (await blockRepository.isBlockedEitherWay({ userId: senderId, otherId })) {
        throw new ForbiddenError('You cannot message that person.', 'USER_BLOCKED');
      }
    }

    if (clientMessageId) {
      const already = await conversationRepository.findMessageByClientId({
        conversationId,
        clientMessageId,
      });
      if (already) {
        const media = await listEntityMedia({ entityType: 'message', entityId: already.id });
        return conversationMapper.toApiMessage(already, { viewerId: senderId, media });
      }
    }

    const message = makeMessage({ conversationId, senderId, body, mediaIds, clientMessageId });

    const created = await transaction.run(async () => {
      const inserted = await conversationRepository.createMessage(message);

      if (mediaIds.length) {
        await attachMedia({
          ids: mediaIds,
          ownerId: senderId,
          entityType: 'message',
          entityId: inserted.id,
        });
      }

      await conversationRepository.touchConversation({ conversationId, messageId: inserted.id });
      await conversationRepository.markRead({ conversationId, userId: senderId, messageId: inserted.id });

      return inserted;
    });

    const saved = await conversationRepository.findMessageById(created.id);
    const media = mediaIds.length
      ? await listEntityMedia({ entityType: 'message', entityId: created.id })
      : [];
    const payload = conversationMapper.toApiMessage(saved, { viewerId: senderId, media });

    // What goes on the wire carries no viewer block: one payload reaches several
    // people, and a `viewer.isMine` computed for the sender would be wrong for every
    // one of them. The client already knows who it is and compares `sender.id`.
    const broadcast = conversationMapper.toApiMessage(saved, { viewerId: null, media });

    try {
      realtime.emitToConversation(conversationId, RealtimeEvent.MESSAGE_NEW, broadcast);

      // Everyone else's inbox badge moves even when they have the app closed on this
      // screen — the conversation room only holds whoever is reading it right now.
      const participants = await conversationRepository.listParticipants(conversationId);
      for (const person of participants) {
        if (person.id === senderId || person.left_at) continue;
        realtime.emitToUser(person.id, RealtimeEvent.CONVERSATION_UPDATED, {
          conversationId,
          lastMessage: broadcast,
        });
      }

      // A message is pushed but not written to the notification feed: the conversation
      // list is already that feed, and a second copy would mean clearing the same thing
      // twice. `muted` on the participant row is the person's own switch for this.
      //
      // A community room is not pushed at all: it can hold thousands, and a phone that
      // buzzes for every line of a public chat is a phone with the app removed.
      if (row.type === ConversationType.COMMUNITY) return payload;
      for (const person of participants) {
        if (person.id === senderId || person.left_at || person.muted) continue;
        await notify({
          userId: person.id,
          actorId: senderId,
          actorName: saved.sender_display_name,
          type: NotificationType.MESSAGE_RECEIVED,
          entityType: 'conversation',
          entityId: conversationId,
          subject: message.body,
          data: { conversationId, messageId: created.id },
          feed: false,
        });
      }
    } catch (err) {
      logger?.warn?.({ err, conversationId }, 'realtime push failed after a message was saved');
    }

    return payload;
  });
}
