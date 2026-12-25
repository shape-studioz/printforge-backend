/**
 * `/v1/conversations`.
 *
 * Every route here needs an account — there is no signed-out view of a private
 * conversation, and a non-participant gets 404 rather than 403, because confirming that
 * a thread exists is itself information about who is talking to whom.
 */
import { Router } from 'express';
import * as validator from '../validators/conversation.validator.js';

export function makeConversationRoutes({ controllers, middleware, callback }) {
  const { validate, requireAuth, limiters } = middleware;
  const router = Router();

  router.use(requireAuth);

  router.get('/', validate({ query: validator.pageQuery }), callback(controllers.list));
  router.post('/', limiters.write, validate({ body: validator.openConversationBody }), callback(controllers.open));

  // Before `/:conversationId`, which would read "unread" and "messages" as ids.
  router.get('/unread', callback(controllers.unread));

  // PUT: opening the room twice is the same room, and the same seat in it.
  router.put(
    '/community/:communityId',
    limiters.write,
    validate({ params: validator.communityIdParam }),
    callback(controllers.openCommunity),
  );

  router.delete(
    '/messages/:messageId',
    validate({ params: validator.messageIdParam }),
    callback(controllers.deleteMessage),
  );

  router.get(
    '/:conversationId',
    validate({ params: validator.conversationIdParam }),
    callback(controllers.get),
  );

  router.get(
    '/:conversationId/messages',
    validate({ params: validator.conversationIdParam, query: validator.messagesQuery }),
    callback(controllers.listMessages),
  );

  router.post(
    '/:conversationId/messages',
    limiters.write,
    validate({ params: validator.conversationIdParam, body: validator.sendMessageBody }),
    callback(controllers.sendMessage),
  );

  router.post(
    '/:conversationId/read',
    validate({ params: validator.conversationIdParam, body: validator.readBody }),
    callback(controllers.markRead),
  );

  router.patch(
    '/:conversationId/participation',
    validate({ params: validator.conversationIdParam, body: validator.participationBody }),
    callback(controllers.updateParticipation),
  );

  return router;
}
