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
  auditRepository,
  passwordService,
  tokenService,
  storage,
  mailer,
  clock,
  transaction,
  googleIdentity,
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
      catalogRepository,
      sessionRepository,
      auditRepository,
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
    }),
    answers: makeAnswerUseCases({
      answerRepository,
      postRepository,
      userRepository,
      auditRepository,
      transaction,
      clock,
      media,
    }),
    comments: makeCommentUseCases({
      commentRepository,
      postRepository,
      answerRepository,
      auditRepository,
      transaction,
      clock,
    }),
    communities: makeCommunityUseCases({
      communityRepository,
      postRepository,
      auditRepository,
      transaction,
    }),
    printRequests: makePrintRequestUseCases({
      printRequestRepository,
      catalogRepository,
      userRepository,
      auditRepository,
      transaction,
      media,
    }),
    social: makeSocialUseCases({
      followRepository,
      userRepository,
      postRepository,
      answerRepository,
      auditRepository,
      transaction,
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
};
