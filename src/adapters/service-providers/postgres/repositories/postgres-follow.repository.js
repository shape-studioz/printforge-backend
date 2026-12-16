/** `FollowRepositoryPort`, backed by Postgres. */
import { FollowRepositoryPort } from '../../../../application/repositories/follow.repository.js';
import { followDb } from '../data-access/follow.db.js';
import { delegate } from './delegate.js';

export function makePostgresFollowRepository({ db = followDb } = {}) {
  return delegate(FollowRepositoryPort, db);
}
