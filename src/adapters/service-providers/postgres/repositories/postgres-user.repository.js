/** `UserRepositoryPort`, backed by Postgres. */
import { UserRepositoryPort } from '../../../../application/repositories/user.repository.js';
import { userDb } from '../data-access/user.db.js';
import { delegate } from './delegate.js';

export function makePostgresUserRepository({ db = userDb } = {}) {
  return delegate(UserRepositoryPort, db);
}
