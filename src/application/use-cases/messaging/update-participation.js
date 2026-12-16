/**
 * Mute a conversation, or leave it.
 *
 * Leaving sets `left_at` rather than deleting the row: the person was part of the
 * history and their read marker should not come back from before they left if they are
 * added again. A direct conversation can be re-opened simply by messaging again, which
 * is what the deduplication key is for.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertParticipant } from '../../../domain/entities/conversation.entity.js';

export function makeUpdateParticipation({ conversationRepository }) {
  return withDomainErrors(async function updateParticipation({ conversationId, userId, muted = null, leave = false }) {
    const participant = await conversationRepository.getParticipant({ conversationId, userId });
    assertParticipant({ participant });

    if (leave) {
      await conversationRepository.leave({ conversationId, userId });
      return { conversationId, hasLeft: true, muted: Boolean(participant.muted) };
    }

    const updated = await conversationRepository.setParticipant({ conversationId, userId, muted });
    return { conversationId, hasLeft: false, muted: Boolean(updated?.muted ?? participant.muted) };
  });
}
