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

export function makeUseCases({
  userRepository,
  sessionRepository,
  catalogRepository,
  mediaRepository,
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
    media: makeMediaUseCases({
      mediaRepository,
      auditRepository,
      storage,
      clock,
      limits,
      bucketName,
      logger,
    }),
  };
}

export { makeAuthUseCases, makeProfileUseCases, makeCatalogUseCases, makeMediaUseCases };
