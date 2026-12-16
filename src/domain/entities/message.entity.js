/**
 * A message.
 *
 * A text message must have text; a media message need not, because its files are the
 * content. `clientMessageId` is the client's own id for the bubble it already drew — it
 * comes back on the saved row so the app reconciles rather than showing it twice.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import { MessageKind, MAX_MESSAGE_LENGTH } from '../constants/conversation.js';

export function makeMessage({
  id = null,
  conversationId,
  senderId,
  kind = MessageKind.TEXT,
  body = '',
  data = null,
  clientMessageId = null,
  mediaIds = [],
  createdAt = null,
  editedAt = null,
  deletedAt = null,
} = {}) {
  const issues = [];

  if (!conversationId) issues.push({ field: 'conversationId', message: 'A message belongs to a conversation.' });
  if (!senderId && kind !== MessageKind.SYSTEM) {
    issues.push({ field: 'senderId', message: 'A message needs a sender.' });
  }

  const bodyValue = String(body ?? '').trim();
  if (bodyValue.length > MAX_MESSAGE_LENGTH) {
    issues.push({ field: 'body', message: 'That message is too long.' });
  }

  const resolvedKind = kind === MessageKind.TEXT && mediaIds.length ? MessageKind.MEDIA : kind;

  if (resolvedKind === MessageKind.TEXT && bodyValue.length === 0) {
    issues.push({ field: 'body', message: 'Write something.' });
  }
  if (resolvedKind === MessageKind.MEDIA && !mediaIds.length && bodyValue.length === 0) {
    issues.push({ field: 'mediaIds', message: 'Attach a file or write something.' });
  }

  if (clientMessageId && String(clientMessageId).length > 64) {
    issues.push({ field: 'clientMessageId', message: 'That client id is too long.' });
  }

  if (issues.length) throw new DomainValidationError(issues);

  return Object.freeze({
    id,
    conversationId,
    senderId: senderId ?? null,
    kind: resolvedKind,
    body: bodyValue,
    data,
    clientMessageId: clientMessageId ? String(clientMessageId) : null,
    mediaIds: Object.freeze([...mediaIds]),
    createdAt,
    editedAt,
    deletedAt,

    isSystem: () => resolvedKind === MessageKind.SYSTEM,
    isDeleted: () => Boolean(deletedAt),
    isSender: (userId) => Boolean(userId) && userId === senderId,
  });
}

/**
 * Only the sender takes a message back, and only their own.
 *
 * No moderator exception: a moderator removing a message from a private conversation
 * they are not in is a different feature, with a different audit trail, and it belongs
 * in the trust-and-safety phase rather than here.
 */
export function assertCanDeleteMessage({ message, userId }) {
  if (!message) throw new DomainError('That message does not exist.', 'MESSAGE_NOT_FOUND');
  if (message.isSystem()) throw new DomainError('That message cannot be removed.', 'MESSAGE_NOT_DELETABLE');
  if (!message.isSender(userId)) throw new DomainError('That is not your message.', 'NOT_MESSAGE_SENDER');
}
