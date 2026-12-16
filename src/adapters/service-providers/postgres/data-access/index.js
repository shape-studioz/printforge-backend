/**
 * The data-access composition root.
 *
 * One object per aggregate, each built by its factory with the shared pool helpers.
 * Nothing above this folder imports `pg`.
 */
export { makeUserDb, userDb, USER_COLUMNS } from './user.db.js';
export { makeSessionDb, sessionDb } from './session.db.js';
export { makeCatalogDb, catalogDb } from './catalog.db.js';
export { makeMediaDb, mediaDb } from './media.db.js';
export { makeAuditDb, auditDb } from './audit.db.js';
export { makePostDb, postDb } from './post.db.js';
export { makeAnswerDb, answerDb } from './answer.db.js';
export { makeCommentDb, commentDb } from './comment.db.js';
export { makeFollowDb, followDb } from './follow.db.js';
export { communityDb, makeCommunityDb } from './community.db.js';
export { printRequestDb, makePrintRequestDb } from './print-request.db.js';
export { conversationDb, makeConversationDb } from './conversation.db.js';
export { notificationDb, makeNotificationDb } from './notification.db.js';
export { printLogDb, makePrintLogDb } from './print-log.db.js';
export { spoolDb, makeSpoolDb } from './spool.db.js';
export { costDefaultsDb, makeCostDefaultsDb } from './cost-defaults.db.js';
export { reportDb, makeReportDb } from './report.db.js';
export { blockDb, makeBlockDb } from './block.db.js';
