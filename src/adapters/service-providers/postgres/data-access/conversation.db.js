/** Conversations, participants and messages, as SQL. */
import { query, queryOne, queryMany } from '../pool.js';
import { notBlocked } from './visibility.js';

const CONVERSATION_SELECT = `
  c.id, c.type, c.title, c.direct_key, c.community_id, c.print_request_id, c.created_by,
  c.last_message_at, c.last_message_id, c.message_count, c.created_at, c.updated_at, c.deleted_at,
  (SELECT cm.name FROM public.communities cm
    WHERE cm.id = c.community_id AND c.type = 'community') AS community_name
`;

const MESSAGE_SELECT = `
  m.id, m.conversation_id, m.sender_id, m.kind, m.body, m.data, m.client_message_id,
  m.created_at, m.edited_at, m.deleted_at,
  u.display_name AS sender_display_name, u.username AS sender_username,
  u.photo_url AS sender_photo_url
`;

const MESSAGE_JOINS = `
  FROM public.messages m
  LEFT JOIN public.users u ON u.id = m.sender_id
`;

export function makeConversationDb({ one = queryOne, many = queryMany, run = query } = {}) {
  return {
    async create(conversation) {
      return one(
        `INSERT INTO public.conversations (type, title, direct_key, community_id, print_request_id, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          conversation.type,
          conversation.title,
          conversation.directKey,
          conversation.communityId,
          conversation.printRequestId,
          conversation.createdBy,
        ],
      );
    },

    /**
     * One conversation, with the viewer's own participant row and unread count.
     *
     * The unread count is computed against the viewer's read marker rather than stored:
     * a stored per-person counter on a hot table is the thing that drifts, and this is
     * one indexed range scan.
     */
    async findById(id, viewerId = null) {
      return one(
        `SELECT ${CONVERSATION_SELECT},
                p.role AS viewer_role, p.left_at AS viewer_left_at, p.muted AS viewer_muted,
                p.last_read_message_id AS viewer_last_read_message_id,
                p.last_read_at AS viewer_last_read_at,
                (SELECT COUNT(*)::INTEGER FROM public.messages m
                  WHERE m.conversation_id = c.id
                    AND m.deleted_at IS NULL
                    AND m.sender_id IS DISTINCT FROM $2::UUID
                    AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at)) AS viewer_unread
           FROM public.conversations c
           LEFT JOIN public.conversation_participants p
             ON p.conversation_id = c.id AND p.user_id = $2::UUID
          WHERE c.id = $1 AND c.deleted_at IS NULL`,
        [id, viewerId],
      );
    },

    async findByDirectKey(directKey) {
      return one(
        `SELECT ${CONVERSATION_SELECT} FROM public.conversations c
          WHERE c.direct_key = $1 AND c.deleted_at IS NULL`,
        [directKey],
      );
    },

    async findCommunityRoom(communityId) {
      return one(
        `SELECT ${CONVERSATION_SELECT} FROM public.conversations c
          WHERE c.community_id = $1 AND c.type = 'community' AND c.deleted_at IS NULL`,
        [communityId],
      );
    },

    /** Safe to race: the unique index lets one insert win, and the caller reads it back. */
    async createCommunityRoom({ communityId, createdBy }) {
      await run(
        `INSERT INTO public.conversations (type, community_id, created_by)
         VALUES ('community', $1, $2)
         ON CONFLICT (community_id) WHERE type = 'community' DO NOTHING`,
        [communityId, createdBy],
      );
    },

    /** The room goes when the community does; its messages stay for any open report. */
    async closeCommunityRoom(communityId) {
      await run(
        `UPDATE public.conversations SET deleted_at = now(), updated_at = now()
          WHERE community_id = $1 AND type = 'community' AND deleted_at IS NULL`,
        [communityId],
      );
    },

    /** Leaving, being removed or being banned from a community ends its chat too. */
    async leaveCommunityRoom({ communityId, userId }) {
      await run(
        `UPDATE public.conversation_participants p SET left_at = now()
           FROM public.conversations c
          WHERE c.id = p.conversation_id AND c.type = 'community' AND c.community_id = $1
            AND p.user_id = $2 AND p.left_at IS NULL`,
        [communityId, userId],
      );
    },

    async findByPrintRequest(printRequestId) {
      return one(
        `SELECT ${CONVERSATION_SELECT} FROM public.conversations c
          WHERE c.print_request_id = $1 AND c.deleted_at IS NULL
          ORDER BY c.created_at ASC
          LIMIT 1`,
        [printRequestId],
      );
    },

    /**
     * The inbox.
     *
     * The other participants of a direct conversation come back as JSON on the row, so
     * a list of twenty threads is one query rather than twenty-one.
     */
    async listForUser({ userId, limit = 21, cursor = null }) {
      const values = [userId];
      const where = ['p.user_id = $1', 'p.left_at IS NULL', 'c.deleted_at IS NULL'];

      if (cursor) {
        values.push(cursor.lastMessageAt, cursor.id);
        const n = values.length;
        where.push(
          `(COALESCE(c.last_message_at, c.created_at), c.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`,
        );
      }
      values.push(limit);

      return many(
        `SELECT ${CONVERSATION_SELECT},
                p.role AS viewer_role, p.muted AS viewer_muted, p.left_at AS viewer_left_at,
                p.last_read_at AS viewer_last_read_at,
                (SELECT COUNT(*)::INTEGER FROM public.messages m
                  WHERE m.conversation_id = c.id
                    AND m.deleted_at IS NULL
                    AND m.sender_id IS DISTINCT FROM $1
                    AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at)) AS viewer_unread,
                lm.body AS last_message_body, lm.kind AS last_message_kind,
                lm.sender_id AS last_message_sender_id, lm.created_at AS last_message_created_at,
                (SELECT jsonb_agg(jsonb_build_object(
                          'id', ou.id,
                          'displayName', ou.display_name,
                          'username', ou.username,
                          'photoUrl', ou.photo_url
                        ))
                   FROM public.conversation_participants op
                   JOIN public.users ou ON ou.id = op.user_id
                  WHERE op.conversation_id = c.id AND op.user_id <> $1 AND op.left_at IS NULL
                ) AS others
           FROM public.conversations c
           JOIN public.conversation_participants p ON p.conversation_id = c.id
           LEFT JOIN public.messages lm ON lm.id = c.last_message_id
          WHERE ${where.join(' AND ')}
          ORDER BY COALESCE(c.last_message_at, c.created_at) DESC, c.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async softDelete(id) {
      return one(
        `UPDATE public.conversations SET deleted_at = now(), updated_at = now()
          WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
        [id],
      );
    },

    /**
     * Add people, idempotently.
     *
     * `ON CONFLICT ... DO UPDATE SET left_at = NULL` so that re-adding someone who left
     * puts them back rather than failing on the primary key — and clears the marker
     * that was hiding the thread from their inbox.
     */
    async addParticipants({ conversationId, userIds, role = 'member' }) {
      if (!userIds.length) return 0;
      const result = await run(
        `INSERT INTO public.conversation_participants (conversation_id, user_id, role)
         SELECT $1, u, $3 FROM UNNEST($2::UUID[]) AS u
         ON CONFLICT (conversation_id, user_id) DO UPDATE SET left_at = NULL`,
        [conversationId, userIds, role],
      );
      return result.rowCount;
    },

    async getParticipant({ conversationId, userId }) {
      if (!userId) return null;
      return one(
        `SELECT conversation_id, user_id, role, last_read_message_id, last_read_at, muted, created_at, left_at
           FROM public.conversation_participants
          WHERE conversation_id = $1 AND user_id = $2`,
        [conversationId, userId],
      );
    },

    async listParticipants(conversationId) {
      return many(
        `SELECT u.id, u.display_name, u.username, u.photo_url,
                p.role, p.muted, p.created_at, p.left_at, p.last_read_at
           FROM public.conversation_participants p
           JOIN public.users u ON u.id = p.user_id
          WHERE p.conversation_id = $1
          ORDER BY p.created_at ASC, u.id ASC`,
        [conversationId],
      );
    },

    async setParticipant({ conversationId, userId, muted = null, role = null }) {
      const values = [conversationId, userId];
      const sets = [];
      if (muted !== null) {
        values.push(muted);
        sets.push(`muted = $${values.length}`);
      }
      if (role !== null) {
        values.push(role);
        sets.push(`role = $${values.length}`);
      }
      if (!sets.length) return null;

      return one(
        `UPDATE public.conversation_participants SET ${sets.join(', ')}
          WHERE conversation_id = $1 AND user_id = $2
          RETURNING conversation_id, user_id, role, muted`,
        values,
      );
    },

    async leave({ conversationId, userId }) {
      const result = await run(
        `UPDATE public.conversation_participants SET left_at = now()
          WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL`,
        [conversationId, userId],
      );
      return result.rowCount > 0;
    },

    async createMessage(message) {
      return one(
        `INSERT INTO public.messages (conversation_id, sender_id, kind, body, data, client_message_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          message.conversationId,
          message.senderId,
          message.kind,
          message.body,
          message.data ? JSON.stringify(message.data) : null,
          message.clientMessageId,
        ],
      );
    },

    async findMessageById(id) {
      return one(`SELECT ${MESSAGE_SELECT} ${MESSAGE_JOINS} WHERE m.id = $1`, [id]);
    },

    /** The idempotency lookup: did this bubble already land? */
    async findMessageByClientId({ conversationId, clientMessageId }) {
      if (!clientMessageId) return null;
      return one(
        `SELECT ${MESSAGE_SELECT} ${MESSAGE_JOINS}
          WHERE m.conversation_id = $1 AND m.client_message_id = $2`,
        [conversationId, clientMessageId],
      );
    },

    /** History, newest first — a chat opens at the bottom and scrolls up. */
    async listMessages({ conversationId, viewerId = null, limit = 51, cursor = null }) {
      const values = [conversationId, viewerId];
      const where = [
        'm.conversation_id = $1',
        // In a shared room, someone you blocked goes quiet. A direct thread keeps its
        // history: it is the evidence a person may still need for a report.
        `(c.type <> 'community' OR ${notBlocked('$2::UUID', 'm.sender_id')})`,
      ];
      if (cursor) {
        values.push(cursor.createdAt, cursor.id);
        const n = values.length;
        where.push(`(m.created_at, m.id) < ($${n - 1}::TIMESTAMPTZ, $${n}::UUID)`);
      }
      values.push(limit);

      return many(
        `SELECT ${MESSAGE_SELECT} ${MESSAGE_JOINS}
           JOIN public.conversations c ON c.id = m.conversation_id
          WHERE ${where.join(' AND ')}
          ORDER BY m.created_at DESC, m.id DESC
          LIMIT $${values.length}`,
        values,
      );
    },

    async softDeleteMessage(id) {
      return one(
        `UPDATE public.messages SET deleted_at = now(), body = ''
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id, conversation_id, sender_id`,
        [id],
      );
    },

    /** The denormalised activity stamp the inbox orders by. */
    async touchConversation({ conversationId, messageId, at = null }) {
      return one(
        `UPDATE public.conversations
            SET last_message_id = $2,
                last_message_at = COALESCE($3::TIMESTAMPTZ, now()),
                message_count = message_count + 1,
                updated_at = now()
          WHERE id = $1
          RETURNING id, last_message_at, message_count`,
        [conversationId, messageId, at],
      );
    },

    /**
     * Move a read marker forward, never backward.
     *
     * `GREATEST` on the timestamp: messages arrive while a read receipt is in flight,
     * and a late receipt must not un-read what has since been seen.
     */
    async markRead({ conversationId, userId, messageId = null, at = null }) {
      return one(
        `UPDATE public.conversation_participants
            SET last_read_message_id = COALESCE($3, last_read_message_id),
                last_read_at = GREATEST(COALESCE(last_read_at, 'epoch'::TIMESTAMPTZ), COALESCE($4::TIMESTAMPTZ, now()))
          WHERE conversation_id = $1 AND user_id = $2
          RETURNING conversation_id, user_id, last_read_message_id, last_read_at`,
        [conversationId, userId, messageId, at],
      );
    },

    /** The badge on the app icon: unread across every conversation. */
    async countUnread(userId) {
      const row = await one(
        `SELECT COALESCE(SUM(sub.unread), 0)::INTEGER AS unread
           FROM public.conversation_participants p
           JOIN public.conversations c ON c.id = p.conversation_id AND c.deleted_at IS NULL
           CROSS JOIN LATERAL (
             SELECT COUNT(*)::INTEGER AS unread
               FROM public.messages m
              WHERE m.conversation_id = c.id
                AND m.deleted_at IS NULL
                AND m.sender_id IS DISTINCT FROM $1
                AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at)
           ) sub
          WHERE p.user_id = $1 AND p.left_at IS NULL`,
        [userId],
      );
      return row?.unread ?? 0;
    },
  };
}

export const conversationDb = makeConversationDb();
