/**
 * One conversation, with its participants.
 *
 * A non-participant gets 404, never 403: confirming that a conversation exists is
 * itself information about who is talking to whom.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { conversationMapper } from '../../mappers/index.js';

export function makeGetConversation({ conversationRepository }) {
  return withDomainErrors(async function getConversation({ conversationId, userId }) {
    const row = await conversationRepository.findById(conversationId, userId);
    if (!row || !row.viewer_role) throw new NotFoundError('Conversation');

    const participants = await conversationRepository.listParticipants(conversationId);
    return conversationMapper.toApiConversation(row, { viewerId: userId, participants });
  });
}
