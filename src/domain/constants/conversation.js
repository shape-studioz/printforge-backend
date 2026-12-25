/**
 * Conversations and the messages in them.
 *
 * `direct` is between exactly two people and is deduplicated by a key built from their
 * ids; `group` is anything else and is not. Keeping them one table and two kinds means
 * the message path, the read markers and the unread count are written once.
 */

export const ConversationType = Object.freeze({
  DIRECT: 'direct',
  GROUP: 'group',
  /** A community's one chat room. Only the server opens it; see `open-community-chat.js`. */
  COMMUNITY: 'community',
});

/** What a client may ask to open. */
export const CONVERSATION_TYPES = Object.freeze([ConversationType.DIRECT, ConversationType.GROUP]);

export const MessageKind = Object.freeze({
  TEXT: 'text',
  MEDIA: 'media',
  /** A line the service wrote: "Alice accepted your offer". Never from a client. */
  SYSTEM: 'system',
});

export const MESSAGE_KINDS = Object.values(MessageKind);

export const ParticipantRole = Object.freeze({
  OWNER: 'owner',
  MEMBER: 'member',
});

export const PARTICIPANT_ROLES = Object.values(ParticipantRole);

/** The events the socket namespace emits. Named once so the app and the server agree. */
export const RealtimeEvent = Object.freeze({
  MESSAGE_NEW: 'message:new',
  MESSAGE_READ: 'message:read',
  MESSAGE_DELETED: 'message:deleted',
  TYPING: 'typing',
  CONVERSATION_UPDATED: 'conversation:updated',
  NOTIFICATION_NEW: 'notification:new',
});

export const MAX_GROUP_PARTICIPANTS = 50;
export const MAX_MESSAGE_LENGTH = 8_000;

/**
 * The key that makes "message Alice" idempotent.
 *
 * Sorted, so it does not matter who starts the conversation. Built in the domain rather
 * than in SQL because it is a rule about identity, not about storage.
 */
export function directKeyFor(userIds) {
  return [...new Set(userIds)].sort().join(':');
}
