/** `/v1/conversations`. */
import { ok, created, noContent, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makeConversationControllers({ useCases }) {
  const paged = (result) => page(result.items, { nextCursor: result.nextCursor });

  return {
    open: async (httpRequest) =>
      created(await useCases.openConversation({ ...httpRequest.body, createdBy: httpRequest.user.id })),

    openCommunity: async (httpRequest) =>
      ok(
        await useCases.openCommunityChat({
          communityId: httpRequest.params.communityId,
          userId: httpRequest.user.id,
        }),
      ),

    list: async (httpRequest) =>
      paged(
        await useCases.listConversations({
          userId: httpRequest.user.id,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    get: async (httpRequest) =>
      ok(
        await useCases.getConversation({
          conversationId: httpRequest.params.conversationId,
          userId: httpRequest.user.id,
        }),
      ),

    listMessages: async (httpRequest) =>
      paged(
        await useCases.listMessages({
          conversationId: httpRequest.params.conversationId,
          userId: httpRequest.user.id,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    sendMessage: async (httpRequest) =>
      created(
        await useCases.sendMessage({
          conversationId: httpRequest.params.conversationId,
          senderId: httpRequest.user.id,
          ...httpRequest.body,
        }),
      ),

    markRead: async (httpRequest) =>
      ok(
        await useCases.markConversationRead({
          conversationId: httpRequest.params.conversationId,
          userId: httpRequest.user.id,
          upToMessageId: httpRequest.body.upToMessageId ?? null,
        }),
      ),

    updateParticipation: async (httpRequest) =>
      ok(
        await useCases.updateParticipation({
          conversationId: httpRequest.params.conversationId,
          userId: httpRequest.user.id,
          muted: httpRequest.body.muted ?? null,
          leave: Boolean(httpRequest.body.leave),
        }),
      ),

    deleteMessage: async (httpRequest) => {
      await useCases.deleteMessage({
        messageId: httpRequest.params.messageId,
        userId: httpRequest.user.id,
      });
      return noContent();
    },

    unread: async (httpRequest) => ok(await useCases.countUnread({ userId: httpRequest.user.id })),
  };
}
