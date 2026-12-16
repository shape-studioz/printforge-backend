/**
 * ★ The composition root.
 *
 * This is the only file in the codebase that decides **which adapter implements which
 * port**. Everything else receives what it needs and has no idea where it came from:
 * a use case asks a `UserRepository` for a person and could not tell you whether the
 * answer came from Postgres, a fake in a test, or a file on disk.
 *
 * Two consequences worth stating plainly, because they are the whole return on the
 * layer split:
 *
 *  - Swapping Postgres for something else means writing one new adapter and editing
 *    *this file*. No use case changes. No controller changes.
 *  - A port that an adapter has failed to implement is caught **here, at boot**, by
 *    `assertImplements` inside each adapter factory — the process refuses to start and
 *    names the missing method, instead of throwing `x.findById is not a function` on
 *    one endpoint at 2am.
 *
 * Nothing imports this file except the entry points.
 */
import config from './config/index.js';
import { createLogger } from './logger/index.js';

import {
  makePostgresUserRepository,
  makePostgresSessionRepository,
  makePostgresCatalogRepository,
  makePostgresMediaRepository,
  makePostgresAuditRepository,
  makePostgresPostRepository,
  makePostgresAnswerRepository,
  makePostgresCommentRepository,
  makePostgresFollowRepository,
  makePostgresCommunityRepository,
  makePostgresPrintRequestRepository,
  makePostgresTransactionService,
  makeGcsStorageService,
  makeConsoleMailerService,
  makeSmtpMailerService,
  makeJwtTokenService,
  makeArgon2PasswordService,
  makeSystemClockService,
  makeGoogleIdentityService,
} from '../adapters/service-providers/index.js';

import { checkConnection, closePool } from '../adapters/service-providers/postgres/pool.js';
import { makeUseCases } from '../application/use-cases/index.js';
import { makeControllers } from '../adapters/inputs/http/controllers/index.js';
import { makeCrons } from '../adapters/inputs/crons/index.js';
import { makeHttpCallback } from './http/http-callback.js';
import {
  validate,
  makeAuthenticationMiddleware,
  makeRateLimiters,
} from './http/middleware/index.js';

/** Which mail adapter the configured transport means. */
function chooseMailer(transport) {
  switch (transport) {
    case 'smtp':
      return makeSmtpMailerService();
    case 'console':
    default:
      return makeConsoleMailerService({ from: config.mail.from });
  }
}

export function createContainer({ overrides = {} } = {}) {
  const logger = createLogger('app');

  // ── Driven adapters: the things this service calls ──────────────────────────
  const userRepository = overrides.userRepository ?? makePostgresUserRepository();
  const sessionRepository = overrides.sessionRepository ?? makePostgresSessionRepository();
  const catalogRepository = overrides.catalogRepository ?? makePostgresCatalogRepository();
  const mediaRepository = overrides.mediaRepository ?? makePostgresMediaRepository();
  const auditRepository = overrides.auditRepository ?? makePostgresAuditRepository();
  const postRepository = overrides.postRepository ?? makePostgresPostRepository();
  const answerRepository = overrides.answerRepository ?? makePostgresAnswerRepository();
  const commentRepository = overrides.commentRepository ?? makePostgresCommentRepository();
  const followRepository = overrides.followRepository ?? makePostgresFollowRepository();
  const communityRepository = overrides.communityRepository ?? makePostgresCommunityRepository();
  const printRequestRepository = overrides.printRequestRepository ?? makePostgresPrintRequestRepository();

  const transaction = overrides.transaction ?? makePostgresTransactionService();
  const storage = overrides.storage ?? makeGcsStorageService();
  const mailer = overrides.mailer ?? chooseMailer(config.mail.transport);
  const tokenService = overrides.tokenService ?? makeJwtTokenService();
  const passwordService = overrides.passwordService ?? makeArgon2PasswordService();
  const clock = overrides.clock ?? makeSystemClockService();
  const googleIdentity = overrides.googleIdentity ?? makeGoogleIdentityService();

  // ── The application ─────────────────────────────────────────────────────────
  const useCases = makeUseCases({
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
    // Limits are *injected* into the domain rather than read by it: the rule "a video
    // may not exceed the limit" is ours, the number is deployment configuration.
    limits: { maxImageBytes: config.storage.maxImageBytes, maxVideoBytes: config.storage.maxVideoBytes },
    bucketName: config.storage.bucket,
  });

  // ── Driving adapters: the things that call this service ─────────────────────
  const controllers = makeControllers({ useCases, checkDatabase: checkConnection, config });
  const crons = makeCrons({ useCases, logger });

  const authentication = makeAuthenticationMiddleware({ userRepository, tokenService, clock });
  const middleware = {
    validate,
    limiters: makeRateLimiters({ isTest: config.isTest }),
    ...authentication,
  };

  return {
    config,
    logger,

    repositories: {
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
    },
    services: { transaction, storage, mailer, tokenService, passwordService, clock, googleIdentity },

    useCases,
    controllers,
    crons,
    middleware,
    callback: makeHttpCallback(),

    checkDatabase: checkConnection,
    shutdown: () => closePool(),
  };
}

export default createContainer;
