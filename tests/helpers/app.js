/**
 * Boots the real app against the real database for integration tests.
 *
 * Deliberately not mocked: the things worth testing here are the SQL, the keyset paging
 * and the cache headers, and a mocked pool would test none of them. Run
 * `docker compose up -d && npm run migrate && npm run seed` first.
 */
import { createApp } from '../../src/index.js';
import { closePool } from '../../src/adapters/service-providers/postgres/pool.js';

let server;

export async function startTestServer() {
  const app = createApp();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return `http://127.0.0.1:${port}`;
}

export async function stopTestServer() {
  if (server) await new Promise((resolve) => server.close(resolve));
  await closePool();
}

export async function api(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    body: text ? JSON.parse(text) : null,
  };
}
