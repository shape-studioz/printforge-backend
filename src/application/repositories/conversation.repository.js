/**
 * Conversations, their participants and their messages.
 *
 * One port: a message cannot be read without the conversation's membership check, and
 * every message written moves the conversation's `last_message_at` in the same
 * transaction. Splitting them would mean two ports that can never be used apart.
 */
import { definePort } from './define-port.js';

export const ConversationRepositoryPort = definePort('ConversationRepository', [
  'create',
  'findById',
  'findByDirectKey',
  'findByPrintRequest',
  'findCommunityRoom',
  'createCommunityRoom',
  'leaveCommunityRoom',
  'closeCommunityRoom',
  'listForUser',
  'softDelete',

  'addParticipants',
  'getParticipant',
  'listParticipants',
  'setParticipant',
  'leave',

  'createMessage',
  'findMessageById',
  'findMessageByClientId',
  'listMessages',
  'softDeleteMessage',
  'touchConversation',
  'markRead',
  'countUnread',
]);
