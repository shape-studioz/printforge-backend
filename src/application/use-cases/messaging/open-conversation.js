/**
 * Open a conversation — or find the one that already exists.
 *
 * "Message Alice" twice must land in the same thread. The deduplication is a sorted key
 * of the two participant ids, unique in the database, so two taps racing each other
 * cannot create two threads: the second insert loses and we read the winner back.
 *
 * Blocked people cannot be opened with, in either direction. A messaging feature that
 * ignores blocks is a harassment feature.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makeConversation } from '../../../domain/entities/conversation.entity.js';
import { ConversationType, ParticipantRole } from '../../../domain/constants/conversation.js';
import { conversationMapper } from '../../mappers/index.js';

export function makeOpenConversation({
  conversationRepository,
  userRepository,
  blockRepository = null,
  transaction,
}) {
  return withDomainErrors(async function openConversation({
    createdBy,
    type = ConversationType.DIRECT,
    participantIds = [],
    title = null,
    communityId = null,
    printRequestId = null,
  }) {
    const conversation = makeConversation({
      type,
      title,
      communityId,
      printRequestId,
      createdBy,
      participantIds,
    });

    for (const userId of conversation.participantIds) {
      if (userId === createdBy) continue;
      const other = await userRepository.findById(userId);
      if (!other || other.deleted_at || other.status !== 'active') throw new NotFoundError('User');

      if (blockRepository && (await blockRepository.isBlockedEitherWay({ a: createdBy, b: userId }))) {
        throw new ForbiddenError('You cannot message that person.', 'USER_BLOCKED');
      }
    }

    if (conversation.isDirect()) {
      const existing = await conversationRepository.findByDirectKey(conversation.directKey);
      if (existing) {
        // Re-adding puts back anyone who had left, which is what tapping "message"
        // again means.
        await conversationRepository.addParticipants({
          conversationId: existing.id,
          userIds: [...conversation.participantIds],
        });
        return conversationMapper.toApiConversation(
          await conversationRepository.findById(existing.id, createdBy),
          { viewerId: createdBy },
        );
      }
    }

    const created = await transaction.run(async () => {
      const row = await conversationRepository.create(conversation);
      await conversationRepository.addParticipants({
        conversationId: row.id,
        userIds: [createdBy],
        role: ParticipantRole.OWNER,
      });
      await conversationRepository.addParticipants({
        conversationId: row.id,
        userIds: conversation.participantIds.filter((id) => id !== createdBy),
      });
      return row;
    });

    return conversationMapper.toApiConversation(
      await conversationRepository.findById(created.id, createdBy),
      { viewerId: createdBy },
    );
  });
}
