/**
 * Driven adapters: the things this service calls.
 *
 * Every one of them implements a port declared in `application/`, and the only file
 * that chooses between them is `infrastructure/container.js`.
 */
export * from './postgres/repositories/index.js';
export { makePostgresTransactionService } from './postgres/postgres-transaction.service.js';
export { makeGcsStorageService } from './gcs/gcs-storage.service.js';
export { makeNeonStorageService } from './neon-storage/neon-storage.service.js';
export { makeR2StorageService } from './r2-storage/r2-storage.service.js';
export { makeConsoleMailerService } from './mail/console-mailer.service.js';
export { makeSmtpMailerService } from './mail/smtp-mailer.service.js';
export { makeJwtTokenService } from './jwt/jwt-token.service.js';
export { makeArgon2PasswordService } from './argon2/argon2-password.service.js';
export { makeSystemClockService } from './system/system-clock.service.js';
export { makeGoogleIdentityService } from './google/google-identity.service.js';
export { makeSocketIoRealtimeService } from './realtime/socket-io-realtime.service.js';
export { makeFcmPushService, makeConsolePushService } from './push/fcm-push.service.js';
