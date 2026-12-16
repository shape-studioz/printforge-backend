/** `PostRepositoryPort`, backed by Postgres. */
import { PostRepositoryPort } from '../../../../application/repositories/post.repository.js';
import { postDb } from '../data-access/post.db.js';
import { delegate } from './delegate.js';

export function makePostgresPostRepository({ db = postDb } = {}) {
  return delegate(PostRepositoryPort, db);
}
