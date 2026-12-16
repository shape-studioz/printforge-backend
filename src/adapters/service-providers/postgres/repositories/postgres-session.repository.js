/** `SessionRepositoryPort`, backed by Postgres. */
import { SessionRepositoryPort } from '../../../../application/repositories/session.repository.js';
import { sessionDb } from '../data-access/session.db.js';
import { delegate } from './delegate.js';

export function makePostgresSessionRepository({ db = sessionDb } = {}) {
  return delegate(SessionRepositoryPort, db);
}
