/**
 * The application layer's composition root.
 *
 * One call builds every use case in the service from the ports it is handed. Above this
 * line nobody injects anything; below it nobody imports an adapter. `container.js` in
 * `infrastructure/` is the only caller, and it is the only file that decides *which*
 * adapter implements each port.
 */
import { makeAuthUseCases } from './auth/index.js';
import { makeProfileUseCases } from './profile/index.js';
import { makeCatalogUseCases } from './catalog/index.js';
import { makeMediaUseCases } from './media/index.js';
import { makePostUseCases } from './posts/index.js';
import { makeAnswerUseCases } from './answers/index.js';
import { makeCommentUseCases } from './comments/index.js';
import { makeSocialUseCases } from './social/index.js';
import { makeCommunityUseCases } from './communities/index.js';
import { makePrintRequestUseCases } from './print-requests/index.js';
import { makeMessagingUseCases } from './messaging/index.js';
import { makeNotificationUseCases } from './notifications/index.js';
import { makeToolUseCases } from './tools/index.js';
import { makeModerationUseCases } from './moderation/index.js';

export function makeUseCases({
  userRepository,
  sessionRepository,
  catalogRepository,
  mediaRepository,
  postRepository,
  answerRepository,
  commentRepository,
  followRepository,
  communityRepository,
  printRequestRepository,
  conversationRepository,
  notificationRepository,
  printLogRepository,
  spoolRepository,
  costDefaultsRepository,
  reportRepository,
  blockRepository,
  auditRepository,
  passwordService,
  tokenService,
  storage,
  mailer,
  clock,
  transaction,
  googleIdentity,
  realtime,
  push,
  logger,
  limits,
  bucketName,
}) {
  const media = makeMediaUseCases({
    mediaRepository,
    auditRepository,
    storage,
    clock,
    limits,
    bucketName,
    logger,
  });

  // Notifications are built first: nearly every other group hands them a `notify`,
  // and the fan-out itself depends on nothing but its own repository and the two
  // fire-and-forget transports.
  const notifications = makeNotificationUseCases({
    notificationRepository,
    realtime,
    push,
    clock,
    logger,
  });
  const notify = notifications.notify;

  // Messaging is built before the groups that talk to it: accepting an offer opens the
  // conversation where the job gets discussed, and that is the whole point of the
  // handoff from the board to the thread.
  const messaging = makeMessagingUseCases({
    conversationRepository,
    communityRepository,
    userRepository,
    blockRepository,
    transaction,
    realtime,
    media,
    notify,
    logger,
  });

  return {
    auth: makeAuthUseCases({
      userRepository,
      sessionRepository,
      auditRepository,
      passwordService,
      tokenService,
      mailer,
      clock,
      transaction,
      googleIdentity,
      logger,
    }),
    profile: makeProfileUseCases({
      userRepository,
      followRepository,
      catalogRepository,
      sessionRepository,
      auditRepository,
      mediaRepository,
      storage,
      transaction,
    }),
    catalog: makeCatalogUseCases({ catalogRepository }),
    media,
    posts: makePostUseCases({
      postRepository,
      catalogRepository,
      userRepository,
      communityRepository,
      auditRepository,
      transaction,
      clock,
      media,
      notify,
    }),
    answers: makeAnswerUseCases({
      answerRepository,
      postRepository,
      userRepository,
      auditRepository,
      transaction,
      clock,
      media,
      notify,
    }),
    comments: makeCommentUseCases({
      commentRepository,
      postRepository,
      answerRepository,
      auditRepository,
      transaction,
      clock,
      notify,
    }),
    communities: makeCommunityUseCases({
      communityRepository,
      conversationRepository,
      postRepository,
      userRepository,
      auditRepository,
      transaction,
      notify,
      publicUrl: media.publicUrl,
    }),
    notifications,
    messaging,
    printRequests: makePrintRequestUseCases({
      printRequestRepository,
      catalogRepository,
      userRepository,
      auditRepository,
      transaction,
      media,
      openConversation: messaging.openConversation,
      notify,
      logger,
    }),
    tools: makeToolUseCases({
      printLogRepository,
      spoolRepository,
      costDefaultsRepository,
      transaction,
      clock,
      logger,
    }),
    moderation: makeModerationUseCases({
      reportRepository,
      blockRepository,
      userRepository,
      sessionRepository,
      followRepository,
      auditRepository,
      transaction,
      clock,
      notify,
      logger,
    }),
    social: makeSocialUseCases({
      followRepository,
      userRepository,
      blockRepository,
      postRepository,
      answerRepository,
      auditRepository,
      transaction,
      notify,
      publicUrl: media.publicUrl,
    }),
  };
}

export {
  makeAuthUseCases,
  makeProfileUseCases,
  makeCatalogUseCases,
  makeMediaUseCases,
  makePostUseCases,
  makeAnswerUseCases,
  makeCommentUseCases,
  makeSocialUseCases,
  makeCommunityUseCases,
  makePrintRequestUseCases,
  makeMessagingUseCases,
  makeNotificationUseCases,
  makeToolUseCases,
  makeModerationUseCases,
};
