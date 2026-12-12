/**
 * Process entry point: migrate, listen, and shut down without dropping requests.
 *
 * Graceful shutdown matters more than it looks on a platform that rolls containers:
 * without it, every deploy returns a handful of connection resets to real users.
 */
import { createApp } from './app.js';
import config from './config/index.js';
import logger from './shared/logger/index.js';
import { closePool, checkConnection } from './db/pool.js';
import { up as runMigrations } from './db/migrator.js';

const log = logger.child({ module: 'server' });

const SHUTDOWN_TIMEOUT_MS = 15_000;

async function main() {
  await checkConnection().catch((err) => {
    log.fatal({ err }, 'cannot reach postgres at boot');
    throw err;
  });

  // Running migrations at boot keeps a single-service deploy honest. The advisory lock in
  // the migrator makes this safe with several replicas starting together.
  if (process.env.RUN_MIGRATIONS_ON_BOOT !== 'false') {
    await runMigrations();
  }

  const app = createApp();
  const server = app.listen(config.port, () => {
    log.info({ port: config.port, env: config.env }, 'printforge backend listening');
  });

  server.keepAliveTimeout = 65_000; // above a typical 60s ALB idle timeout
  server.headersTimeout = 66_000;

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
        await closePool();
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

main().catch((err) => {
  log.fatal({ err: { message: err?.message, stack: err?.stack } }, 'failed to start');
  process.exit(1);
});
