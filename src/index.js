/**
 * Process entry point: build the container, migrate, listen, and shut down without
 * dropping requests.
 *
 * Graceful shutdown matters more than it looks on a platform that rolls containers:
 * without it, every deploy returns a handful of connection resets to real users.
 */
import { createContainer } from './infrastructure/container.js';
import { createExpressApp } from './infrastructure/http/express-app.js';
import { up as runMigrations } from './adapters/service-providers/postgres/migrator.js';
import logger from './infrastructure/logger/index.js';

const log = logger.child({ module: 'server' });

const SHUTDOWN_TIMEOUT_MS = 15_000;

/** Exported so a test can build the same app the server runs, without listening. */
export function createApp(options = {}) {
  const container = createContainer(options);
  return createExpressApp({
    controllers: container.controllers,
    middleware: container.middleware,
    callback: container.callback,
    config: container.config,
  });
}

async function main() {
  const container = createContainer();

  await container.checkDatabase().catch((err) => {
    log.fatal({ err }, 'cannot reach postgres at boot');
    throw err;
  });

  // Running migrations at boot keeps a single-service deploy honest. The advisory lock
  // in the migrator makes this safe with several replicas starting together.
  if (process.env.RUN_MIGRATIONS_ON_BOOT !== 'false') {
    await runMigrations();
  }

  const app = createExpressApp({
    controllers: container.controllers,
    middleware: container.middleware,
    callback: container.callback,
    config: container.config,
  });

  const server = app.listen(container.config.port, () => {
    log.info({ port: container.config.port, env: container.config.env }, 'printforge backend listening');
  });

  server.keepAliveTimeout = 65_000; // above a typical 60s ALB idle timeout
  server.headersTimeout = 66_000;

  // The socket namespace rides on the same HTTP server: one port, one TLS terminator,
  // and a deploy that drains both at once. Until this line runs — in tests, in a worker
  // process — every realtime emit is a no-op, and nothing in the application notices.
  container.services.realtime.attach(server, {
    tokenService: container.services.tokenService,
    conversationRepository: container.repositories.conversationRepository,
    config: container.config,
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    log.info({ signal }, 'shutting down');

    const forced = setTimeout(() => {
      log.error('shutdown timed out — forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forced.unref();

    server.close(async (err) => {
      if (err) log.error({ err }, 'error while closing the http server');
      try {
        // Sockets first: an open socket keeps the server from closing, and a client
        // that is told to go away reconnects to the new instance instead of hanging.
        await container.services.realtime.close?.();
        await container.shutdown();
      } catch (poolErr) {
        log.error({ err: poolErr }, 'error while closing the pg pool');
      }
      clearTimeout(forced);
      log.info('shutdown complete');
      process.exit(err ? 1 : 0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    log.error({ err: reason }, 'unhandled promise rejection');
  });
  process.on('uncaughtException', (err) => {
    log.fatal({ err }, 'uncaught exception — exiting');
    shutdown('uncaughtException');
  });
}

// Only run the server when this file is the process entry, so importing `createApp`
// from a test does not start listening on a port.
const isEntryPoint = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isEntryPoint) {
  main().catch((err) => {
    log.fatal({ err: { message: err?.message, stack: err?.stack } }, 'failed to start');
    process.exit(1);
  });
}
