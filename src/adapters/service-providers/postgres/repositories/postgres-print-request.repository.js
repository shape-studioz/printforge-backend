/** The Postgres side of `PrintRequestRepositoryPort`. */
import { PrintRequestRepositoryPort } from '../../../../application/repositories/print-request.repository.js';
import { printRequestDb } from '../data-access/print-request.db.js';
import { delegate } from './delegate.js';

export function makePostgresPrintRequestRepository({ db = printRequestDb } = {}) {
  return delegate(PrintRequestRepositoryPort, db);
}
