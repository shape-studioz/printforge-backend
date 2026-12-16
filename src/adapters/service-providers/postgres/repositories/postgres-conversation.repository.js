/** The Postgres side of `ConversationRepositoryPort`. */
import { ConversationRepositoryPort } from '../../../../application/repositories/conversation.repository.js';
import { conversationDb } from '../data-access/conversation.db.js';
import { delegate } from './delegate.js';

export function makePostgresConversationRepository({ db = conversationDb } = {}) {
  return delegate(ConversationRepositoryPort, db);
}
