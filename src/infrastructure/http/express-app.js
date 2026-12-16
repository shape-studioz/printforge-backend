/**
 * The express application, with no `listen` in it, so tests can mount it directly.
 *
 * Middleware order is load-bearing: request id first (everything after it logs with the
 * id), then logging, then security and parsing, then routes, then the 404, then the one
 * error handler last.
 */
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import { requestId } from './middleware/request-id.js';
import { requestLog } from './middleware/request-log.js';
import { makeErrorHandler, notFoundHandler } from './middleware/error-handler.js';
import { mountRoutes } from '../../rest-service.js';

export function createExpressApp({ controllers, middleware, callback, config }) {
  const app = express();

  // Behind a load balancer, `req.ip` must be the client and not the proxy, or every
  // rate limit keys on one address.
  app.set('trust proxy', config.isProduction ? 1 : false);
  app.disable('x-powered-by');
  app.set('etag', 'strong');

  app.use(requestId);
  app.use(requestLog);

  app.use(
    helmet({
      // This is a JSON API consumed by a native app — no documents, so no CSP to speak of.
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin(origin, cb) {
        // A native app sends no Origin at all. Browsers do, and only allow-listed ones pass.
        if (!origin || config.corsOrigins.length === 0 || config.corsOrigins.includes(origin)) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: false,
      exposedHeaders: ['X-Request-Id', 'ETag', 'Retry-After', 'RateLimit'],
      maxAge: 86_400,
    }),
  );

  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(middleware.limiters.global);

  mountRoutes(app, { controllers, middleware, callback });

  app.use(notFoundHandler);
  app.use(makeErrorHandler({ isProduction: config.isProduction }));

  return app;
}
