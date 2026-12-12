/**
 * The one Postgres pool, plus the two helpers every `*.db.js` file is allowed to use:
 * `query` and `withTransaction`.
 *
 * Nothing above the data-access layer imports `pg`. Nothing below it imports express.
 */
import pg from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';
import config from '../config/index.js';
import { createLogger } from '../shared/logger/index.js';
import { AppError, ConflictError, ServiceUnavailableError } from '../shared/errors/index.js';

const log = createLogger('db');

// Postgres returns BIGINT as a string to avoid precision loss. Every bigint we define is a
// counter that fits comfortably in a JS number, and the API contract says they are numbers.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number.parseInt(value, 10));
// NUMERIC — money and weights. Parsed as float; all monetary maths happens in Postgres.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (value) => Number.parseFloat(value));

export const pool = new pg.Pool({
  connectionString: config.db.url,
  max: config.db.poolMax,
  idleTimeoutMillis: config.db.idleTimeoutMs,
  connectionTimeoutMillis: config.db.connectionTimeoutMs,
  statement_timeout: config.db.statementTimeoutMs,
  ssl: config.db.ssl ? { rejectUnauthorized: false } : undefined,
  application_name: 'printforge-backend',
});

pool.on('error', (err) => {
  // An idle client blew up. The pool discards it; we only need to know it happened.
  log.error({ err }, 'idle postgres client error');
});

/** Transaction-aware: inside `withTransaction`, queries run on that transaction's client. */
const txStorage = new AsyncLocalStorage();

const SLOW_QUERY_MS = 300;

/**
 * Run one parameterised statement. Always pass values as `$1, $2` — never interpolate.
 *
 * @param {string} text
 * @param {unknown[]} [values]
 * @returns {Promise<import('pg').QueryResult>}
 */
export async function query(text, values = []) {
  const client = txStorage.getStore()?.client ?? pool;
  const startedAt = process.hrtime.bigint();
  try {
    const result = await client.query(text, values);
    const ms = Number(process.hrtime.bigint() - startedAt) / 1e6;
    if (ms > SLOW_QUERY_MS) {
      log.warn({ ms: Math.round(ms), rows: result.rowCount, sql: squash(text) }, 'slow query');
    } else {
      log.trace({ ms: Math.round(ms), rows: result.rowCount, sql: squash(text) }, 'query');
    }
    return result;
  } catch (err) {
    log.error({ err, sql: squash(text) }, 'query failed');
    throw translatePgError(err);
  }
}

/** First row, or `null`. The shape most lookups want. */
export async function queryOne(text, values = []) {
  const { rows } = await query(text, values);
  return rows[0] ?? null;
}

/** All rows. */
export async function queryMany(text, values = []) {
  const { rows } = await query(text, values);
  return rows;
}

/**
 * Run `fn` inside a transaction. Nested calls join the outer transaction rather than
 * opening a second one, so a service can compose other services safely.
 */
export async function withTransaction(fn) {
  const existing = txStorage.getStore();
  if (existing) return fn(existing.client);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await txStorage.run({ client }, () => fn(client));
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      log.error({ err: rollbackErr }, 'rollback failed');
    }
    throw err instanceof AppError ? err : translatePgError(err);
  } finally {
    client.release();
  }
}

/** True when the current call is already inside a transaction. */
export function inTransaction() {
  return Boolean(txStorage.getStore());
}

export async function checkConnection() {
  const { rows } = await pool.query('SELECT 1 AS ok');
  return rows[0]?.ok === 1;
}

export async function closePool() {
  await pool.end();
}

/**
 * Postgres error codes that mean "the caller did something wrong" become the matching
 * AppError, so a unique-violation on signup is a 409 and not a 500.
 */
export function translatePgError(err) {
  if (err instanceof AppError) return err;
  switch (err?.code) {
    case '23505': // unique_violation
      return new ConflictError('That value is already taken.', 'DUPLICATE_VALUE', {
        constraint: err.constraint ?? null,
      });
    case '23503': // foreign_key_violation
      return new ConflictError('A referenced record does not exist.', 'FOREIGN_KEY_VIOLATION', {
        constraint: err.constraint ?? null,
      });
    case '23514': // check_violation
      return new ConflictError('A value failed a database constraint.', 'CHECK_VIOLATION', {
        constraint: err.constraint ?? null,
      });
    case '40001': // serialization_failure
    case '40P01': // deadlock_detected
      return new AppError('The request conflicted with another and was not applied. Retry.', {
        status: 409,
        code: 'WRITE_CONFLICT',
      });
    case '57014': // query_canceled — our statement_timeout
      return new AppError('The query took too long and was cancelled.', { status: 504, code: 'QUERY_TIMEOUT' });
    case 'ECONNREFUSED':
    case '08006':
    case '08003':
      return new ServiceUnavailableError('The database is unreachable.', 'DB_UNAVAILABLE');
    default:
      return new AppError('A database error occurred.', { status: 500, code: 'DB_ERROR', cause: err });
  }
}

function squash(sql) {
  return sql.replace(/\s+/g, ' ').trim().slice(0, 300);
}

export default { pool, query, queryOne, queryMany, withTransaction, withTransactionClient: withTransaction };
