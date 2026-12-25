/** The messaging group's composition root. */
import { makeOpenConversation } from './open-conversation.js';
import { makeOpenCommunityChat } from './open-community-chat.js';
import { makeListConversations } from './list-conversations.js';
import { makeGetConversation } from './get-conversation.js';
import { makeSendMessage } from './send-message.js';
import { makeListMessages } from './list-messages.js';
import { makeMarkConversationRead } from './mark-conversation-read.js';
import { makeDeleteMessage } from './delete-message.js';
import { makeUpdateParticipation } from './update-participation.js';
import { makeCountUnread } from './count-unread.js';

export function makeMessagingUseCases({
  conversationRepository,
  userRepository,
  blockRepository,
  communityRepository,
  transaction,
  realtime,
  media,
  notify,
  logger,
}) {
  return {
    openConversation: makeOpenConversation({
      conversationRepository,
      userRepository,
      blockRepository,
      transaction,
    }),
    openCommunityChat: makeOpenCommunityChat({ conversationRepository, communityRepository }),
    listConversations: makeListConversations({ conversationRepository }),
    getConversation: makeGetConversation({ conversationRepository }),
    sendMessage: makeSendMessage({
      conversationRepository,
      blockRepository,
      transaction,
      realtime,
      attachMedia: media.attachMedia,
      listEntityMedia: media.listEntityMedia,
      notify,
      logger,
    }),
    listMessages: makeListMessages({
      conversationRepository,
      listEntityMedia: media.listEntityMedia,
    }),
    markConversationRead: makeMarkConversationRead({ conversationRepository, realtime, logger }),
    deleteMessage: makeDeleteMessage({
      conversationRepository,
      realtime,
      removeEntityMedia: media.removeEntityMedia,
      logger,
    }),
    updateParticipation: makeUpdateParticipation({ conversationRepository }),
    countUnread: makeCountUnread({ conversationRepository }),
  };
}
