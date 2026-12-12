/**
 * One pino logger for the process, plus a per-request child bound to the request id.
 *
 * Rules:
 *  - Never log a password, token, refresh token, Authorization header or email body.
 *    The redaction list below is the enforcement, not a convention.
 *  - Every log line inside a request carries `requestId`, so one user's failure can be
 *    pulled out of a day of traffic with a single grep.
 */
import pino from 'pino';
import { AsyncLocalStorage } from 'node:async_hooks';
import config from '../../config/index.js';

export const requestContext = new AsyncLocalStorage();

const redact = {
  paths: [
    'req.headers.authorization',
    'req.headers.cookie',
    'req.body.password',
    'req.body.newPassword',
    'req.body.currentPassword',
    'req.body.refreshToken',
    'req.body.idToken',
    'req.body.token',
    'res.headers["set-cookie"]',
    'password',
    'passwordHash',
    'password_hash',
    'refreshToken',
    'refresh_token',
    'accessToken',
    'access_token',
    'idToken',
    'tokenHash',
    'token_hash',
    '*.password',
    '*.passwordHash',
    '*.refreshToken',
  ],
  censor: '[redacted]',
};

const base = pino({
  level: config.log.level,
  redact,
  base: { service: 'printforge-backend', env: config.env },
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label) => ({ level: label }),
  },
  // The request id travels in async-local storage so a service three calls deep
  // does not have to be handed a logger to be traceable.
  mixin() {
    const store = requestContext.getStore();
    return store?.requestId ? { requestId: store.requestId } : {};
  },
  ...(config.log.pretty
    ? {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss.l', ignore: 'pid,hostname,service,env' },
        },
      }
    : {}),
});

/** A named child logger, e.g. `logger.child({ module: 'auth' })`. */
export function createLogger(name, bindings = {}) {
  return base.child({ module: name, ...bindings });
}

export const logger = base;
export default base;
