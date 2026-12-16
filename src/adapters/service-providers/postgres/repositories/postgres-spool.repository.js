/** The Postgres side of `SpoolRepositoryPort`. */
import { SpoolRepositoryPort } from '../../../../application/repositories/spool.repository.js';
import { spoolDb } from '../data-access/spool.db.js';
import { delegate } from './delegate.js';

export function makePostgresSpoolRepository({ db = spoolDb } = {}) {
  return delegate(SpoolRepositoryPort, db);
}
