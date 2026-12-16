/** The Postgres side of `PrintLogRepositoryPort`. */
import { PrintLogRepositoryPort } from '../../../../application/repositories/print-log.repository.js';
import { printLogDb } from '../data-access/print-log.db.js';
import { delegate } from './delegate.js';

export function makePostgresPrintLogRepository({ db = printLogDb } = {}) {
  return delegate(PrintLogRepositoryPort, db);
}
