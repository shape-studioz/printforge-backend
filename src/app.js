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
import config from './config/index.js';
import { requestId } from './middleware/requestId.js';
import { requestLog } from './middleware/requestLog.js';
import { globalLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { mountRoutes } from './routes.js';

export function createApp() {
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
      origin(origin, callback) {
        // A native app sends no Origin at all. Browsers do, and only allow-listed ones pass.
        if (!origin || config.corsOrigins.length === 0 || config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: false,
      exposedHeaders: ['X-Request-Id', 'ETag', 'Retry-After', 'RateLimit'],
      maxAge: 86_400,
    }),
  );

  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.use(globalLimiter);

  mountRoutes(app);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
