/** The Postgres side of `CommunityRepositoryPort`. */
import { CommunityRepositoryPort } from '../../../../application/repositories/community.repository.js';
import { communityDb } from '../data-access/community.db.js';
import { delegate } from './delegate.js';

export function makePostgresCommunityRepository({ db = communityDb } = {}) {
  return delegate(CommunityRepositoryPort, db);
}
