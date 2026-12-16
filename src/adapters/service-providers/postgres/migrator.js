/**
 * The migration runner.
 *
 * Salesmate convention, kept deliberately:
 *   - one file per change, `migrations/YYYYMMDDHHMMSS-<verb>-<subject>.js`
 *   - each exports `{ up, down }` taking a query function
 *   - raw SQL, `CREATE TABLE IF NOT EXISTS`, and a `down` that undoes exactly the `up`
 *   - indexes live in their own files, never inlined in a create-table migration
 *
 * Added here because this repo owns its runner: an advisory lock, so two instances
 * booting at once cannot run the same migration twice, and a checksum per applied file,
 * so editing a migration that already ran is caught instead of silently diverging.
 */
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pool } from './pool.js';
import { createLogger } from '../../../infrastructure/logger/index.js';

const log = createLogger('migrator');

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'migrations');
const LOCK_ID = 4_173_2026; // arbitrary but fixed: one lock namespace for this app

const FILENAME_RE = /^(\d{14})-[a-z0-9-]+\.js$/;

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      checksum    TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

export async function listMigrationFiles() {
  let entries;
  try {
    entries = await readdir(MIGRATIONS_DIR);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const files = entries.filter((f) => f.endsWith('.js'));
  for (const file of files) {
    if (!FILENAME_RE.test(file)) {
      throw new Error(
        `Migration "${file}" does not match YYYYMMDDHHMMSS-kebab-case-name.js. ` +
          'Create it with `npm run migrate:create -- <name>` so ordering stays total.',
      );
    }
  }
  return files.sort();
}

async function loadMigration(file) {
  const full = path.join(MIGRATIONS_DIR, file);
  const source = await readFile(full, 'utf8');
  const checksum = createHash('sha256').update(source).digest('hex').slice(0, 32);
  const mod = await import(pathToFileURL(full).href);
  const migration = mod.default ?? mod;
  if (typeof migration.up !== 'function') throw new Error(`Migration "${file}" has no \`up\` export.`);
  if (typeof migration.down !== 'function') throw new Error(`Migration "${file}" has no \`down\` export.`);
  return { id: file.slice(0, 14), file, checksum, ...migration };
}

/** Everything on disk, paired with its applied row when there is one. */
export async function status() {
  const client = await pool.connect();
  try {
    await ensureMigrationsTable(client);
    const { rows } = await client.query('SELECT id, name, checksum, applied_at FROM schema_migrations ORDER BY id');
    const applied = new Map(rows.map((r) => [r.id, r]));
    const files = await listMigrationFiles();
    const onDisk = await Promise.all(files.map(loadMigration));

    const report = onDisk.map((m) => {
      const row = applied.get(m.id);
      return {
        id: m.id,
        file: m.file,
        applied: Boolean(row),
        appliedAt: row?.applied_at ?? null,
        changedSinceApplied: Boolean(row) && row.checksum !== m.checksum,
      };
    });

    const orphans = [...applied.keys()].filter((id) => !onDisk.some((m) => m.id === id));
    return { migrations: report, orphans };
  } finally {
    client.release();
  }
}

/**
 * Apply every pending migration, oldest first, each in its own transaction.
 *
 * One failing migration leaves the ones before it applied — which is correct: a partial
 * roll-forward is recoverable, a half-applied single migration is not.
 */
export async function up({ to = null } = {}) {
  return withAdvisoryLock(async (client) => {
    await ensureMigrationsTable(client);
    const { rows } = await client.query('SELECT id, checksum FROM schema_migrations');
    const applied = new Map(rows.map((r) => [r.id, r.checksum]));

    const files = await listMigrationFiles();
    const applied_ = [];

    for (const file of files) {
      const migration = await loadMigration(file);

      if (applied.has(migration.id)) {
        if (applied.get(migration.id) !== migration.checksum) {
          throw new Error(
            `Migration "${file}" was edited after it ran. Never edit an applied migration — ` +
              'write a new one. (Dev only: roll it back first with `npm run migrate:down`.)',
          );
        }
        continue;
      }

      if (to && migration.id > to) break;

      const startedAt = Date.now();
      log.info({ file }, 'applying migration');
      try {
        await client.query('BEGIN');
        await migration.up(makeQuery(client));
        const durationMs = Date.now() - startedAt;
        await client.query(
          'INSERT INTO schema_migrations (id, name, checksum, duration_ms) VALUES ($1, $2, $3, $4)',
          [migration.id, file, migration.checksum, durationMs],
        );
        await client.query('COMMIT');
        log.info({ file, durationMs }, 'migration applied');
        applied_.push(file);
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        log.error({ err, file }, 'migration failed — rolled back');
        throw err;
      }
    }

    if (applied_.length === 0) log.info('database already up to date');
    return applied_;
  });
}

/** Roll back the most recent `count` migrations, newest first. */
export async function down({ count = 1 } = {}) {
  return withAdvisoryLock(async (client) => {
    await ensureMigrationsTable(client);
    const { rows } = await client.query('SELECT id, name FROM schema_migrations ORDER BY id DESC LIMIT $1', [count]);
    const reverted = [];

    for (const row of rows) {
      const migration = await loadMigration(row.name);
      log.info({ file: row.name }, 'reverting migration');
      try {
        await client.query('BEGIN');
        await migration.down(makeQuery(client));
        await client.query('DELETE FROM schema_migrations WHERE id = $1', [row.id]);
        await client.query('COMMIT');
        reverted.push(row.name);
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        log.error({ err, file: row.name }, 'revert failed — rolled back');
        throw err;
      }
    }
    return reverted;
  });
}

function makeQuery(client) {
  /** What a migration file receives: `await sql('CREATE TABLE …')`. */
  return (text, values = []) => client.query(text, values);
}

/**
 * A session-level advisory lock around the whole run. Two app instances starting
 * together is the normal case on a rolling deploy; without this they race.
 */
async function withAdvisoryLock(fn) {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    return await fn(client);
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    client.release();
  }
}

export function nextMigrationTimestamp(date = new Date()) {
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return (
    `${date.getUTCFullYear()}${p(date.getUTCMonth() + 1)}${p(date.getUTCDate())}` +
    `${p(date.getUTCHours())}${p(date.getUTCMinutes())}${p(date.getUTCSeconds())}`
  );
}

export { MIGRATIONS_DIR };
