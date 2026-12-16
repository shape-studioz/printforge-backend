/**
 * A conversation.
 *
 * Membership is the only permission that matters here, and it is asked on every read
 * and every write — so it lives on the entity rather than being re-derived in each use
 * case. A conversation someone has left is still readable to them up to the point they
 * left, which is why `left_at` is a timestamp and not a deletion.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import {
  ConversationType,
  MAX_GROUP_PARTICIPANTS,
  directKeyFor,
} from '../constants/conversation.js';

export function makeConversation({
  id = null,
  type = ConversationType.DIRECT,
  title = null,
  directKey = null,
  communityId = null,
  printRequestId = null,
  createdBy,
  participantIds = [],
  lastMessageAt = null,
  lastMessageId = null,
  messageCount = 0,
  createdAt = null,
  updatedAt = null,
  deletedAt = null,
} = {}) {
  const issues = [];

  if (!createdBy) issues.push({ field: 'createdBy', message: 'A conversation needs a creator.' });

  const members = [...new Set([createdBy, ...participantIds].filter(Boolean))];

  if (type === ConversationType.DIRECT) {
    if (members.length !== 2) {
      issues.push({
        field: 'participantIds',
        message: 'A direct conversation is between exactly two people.',
      });
    }
    if (title) issues.push({ field: 'title', message: 'A direct conversation has no title.' });
  } else {
    if (members.length < 2) {
      issues.push({ field: 'participantIds', message: 'Add someone to talk to.' });
    }
    if (members.length > MAX_GROUP_PARTICIPANTS) {
      issues.push({
        field: 'participantIds',
        message: `A group holds at most ${MAX_GROUP_PARTICIPANTS} people.`,
      });
    }
    if (title && String(title).trim().length > 120) {
      issues.push({ field: 'title', message: 'That title is too long.' });
    }
  }

  if (issues.length) throw new DomainValidationError(issues);

  const key =
    type === ConversationType.DIRECT ? (directKey ?? directKeyFor(members)) : null;

  return Object.freeze({
    id,
    type,
    title: title ? String(title).trim() : null,
    directKey: key,
    communityId,
    printRequestId,
    createdBy,
    participantIds: Object.freeze(members),
    lastMessageAt,
    lastMessageId,
    messageCount,
    createdAt,
    updatedAt,
    deletedAt,

    isDirect: () => type === ConversationType.DIRECT,
    isDeleted: () => Boolean(deletedAt),
  });
}

/**
 * Participation, checked once and reused.
 *
 * A non-participant gets 404, not 403: confirming that a conversation exists is itself
 * information about who is talking to whom.
 */
export function assertParticipant({ participant, hasLeft = false }) {
  if (!participant) throw new DomainError('That conversation does not exist.', 'CONVERSATION_NOT_FOUND');
  if (hasLeft || participant.left_at) {
    throw new DomainError('You have left that conversation.', 'CONVERSATION_LEFT');
  }
}
