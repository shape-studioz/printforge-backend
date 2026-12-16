/** `MediaRepositoryPort`, backed by Postgres. */
import { MediaRepositoryPort } from '../../../../application/repositories/media.repository.js';
import { mediaDb } from '../data-access/media.db.js';
import { delegate } from './delegate.js';

export function makePostgresMediaRepository({ db = mediaDb } = {}) {
  return delegate(MediaRepositoryPort, db);
}
