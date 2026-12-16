/**
 * The controller layer's composition root.
 *
 * Each group is handed only its own use cases, so a media controller cannot reach into
 * auth by accident.
 */
import { makeAuthControllers } from './auth/index.js';
import { makeProfileControllers } from './profile/index.js';
import { makeCatalogControllers } from './catalog/index.js';
import { makeMediaControllers } from './media/index.js';
import { makePostControllers } from './posts/index.js';
import { makeAnswerControllers } from './answers/index.js';
import { makeCommentControllers } from './comments/index.js';
import { makeSocialControllers } from './social/index.js';
import { makeCommunityControllers } from './communities/index.js';
import { makePrintRequestControllers } from './print-requests/index.js';
import { makeConversationControllers } from './conversations/index.js';
import { makeNotificationControllers } from './notifications/index.js';
import { makeToolControllers } from './tools/index.js';
import { makeModerationControllers } from './moderation/index.js';
import { makeAdminControllers } from './admin/index.js';
import { makeHealthControllers } from './health/index.js';

export function makeControllers({ useCases, checkDatabase, config }) {
  return {
    auth: makeAuthControllers({ useCases: useCases.auth }),
    profile: makeProfileControllers({ useCases: useCases.profile }),
    catalog: makeCatalogControllers({ useCases: useCases.catalog }),
    media: makeMediaControllers({ useCases: useCases.media }),
    posts: makePostControllers({ useCases: useCases.posts }),
    answers: makeAnswerControllers({ useCases: useCases.answers }),
    comments: makeCommentControllers({ useCases: useCases.comments }),
    social: makeSocialControllers({ useCases: useCases.social }),
    communities: makeCommunityControllers({ useCases: useCases.communities }),
    printRequests: makePrintRequestControllers({ useCases: useCases.printRequests }),
    conversations: makeConversationControllers({ useCases: useCases.messaging }),
    notifications: makeNotificationControllers({ useCases: useCases.notifications }),
    tools: makeToolControllers({ useCases: useCases.tools }),
    moderation: makeModerationControllers({ useCases: useCases.moderation }),
    admin: makeAdminControllers({ useCases: useCases.moderation }),
    health: makeHealthControllers({ checkDatabase, config }),
  };
}
