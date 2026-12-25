/**
 * Conversation and message rows → the API.
 *
 * A direct conversation has no title of its own: it is named after the other person,
 * and the client needs that person's card to render the row. `others` arrives as JSON
 * on the listing query so an inbox of twenty threads is one round trip.
 */
import { makeConversation } from '../../domain/entities/conversation.entity.js';
import { makeMessage } from '../../domain/entities/message.entity.js';
import { ConversationType } from '../../domain/constants/conversation.js';

export function toDomainMessage(row) {
  if (!row) return null;
  return makeMessage({
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    kind: row.kind,
    // A deleted message's body is blanked in the database; the entity would refuse an
    // empty text message, so it is rebuilt as what it now is: a tombstone.
    body: row.deleted_at ? '(deleted)' : row.body,
    data: row.data ?? null,
    clientMessageId: row.client_message_id ?? null,
    createdAt: row.created_at,
    editedAt: row.edited_at ?? null,
    deletedAt: row.deleted_at ?? null,
  });
}

export function toApiMessage(row, { viewerId = null, media = [] } = {}) {
  if (!row) return null;
  const message = toDomainMessage(row);
  return {
    id: message.id,
    conversationId: message.conversationId,
    kind: message.kind,
    body: message.isDeleted() ? '' : message.body,
    data: message.data,
    clientMessageId: message.clientMessageId,
    sender: message.senderId
      ? {
          id: message.senderId,
          displayName: row.sender_display_name,
          username: row.sender_username,
          photoUrl: row.sender_photo_url ?? null,
        }
      : null,
    media,
    deleted: message.isDeleted(),
    createdAt: message.createdAt,
    editedAt: message.editedAt,
    // Omitted entirely when there is no viewer: a broadcast payload that claims a
    // message is "mine" is wrong for everyone who receives it.
    ...(viewerId ? { viewer: { isMine: message.isSender(viewerId) } } : {}),
  };
}

function titleFor(row, others) {
  if (row.type === ConversationType.GROUP) return row.title ?? null;
  if (row.type === ConversationType.COMMUNITY) return row.community_name ?? null;
  return others?.[0]?.displayName ?? null;
}

export function toApiConversation(row, { viewerId = null, participants = null } = {}) {
  if (!row) return null;
  const others = row.others ?? null;

  return {
    id: row.id,
    type: row.type,
    title: titleFor(row, others),
    communityId: row.community_id ?? null,
    printRequestId: row.print_request_id ?? null,
    others: others ?? undefined,
    participants: participants
      ? participants.map((p) => ({
          id: p.id,
          displayName: p.display_name,
          username: p.username,
          photoUrl: p.photo_url ?? null,
          role: p.role,
          leftAt: p.left_at ?? null,
        }))
      : undefined,
    lastMessage: row.last_message_id
      ? {
          id: row.last_message_id,
          body: row.last_message_body ?? '',
          kind: row.last_message_kind ?? null,
          senderId: row.last_message_sender_id ?? null,
          createdAt: row.last_message_created_at ?? row.last_message_at,
        }
      : null,
    counts: { messages: row.message_count ?? 0, unread: row.viewer_unread ?? 0 },
    lastMessageAt: row.last_message_at ?? null,
    createdAt: row.created_at,
    viewer: {
      role: row.viewer_role ?? null,
      muted: Boolean(row.viewer_muted),
      hasLeft: Boolean(row.viewer_left_at),
      lastReadAt: row.viewer_last_read_at ?? null,
      isMine: row.created_by === viewerId,
    },
  };
}

export { makeConversation };
