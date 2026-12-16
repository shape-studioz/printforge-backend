/** The Postgres side of `BlockRepositoryPort`. */
import { BlockRepositoryPort } from '../../../../application/repositories/block.repository.js';
import { blockDb } from '../data-access/block.db.js';
import { delegate } from './delegate.js';

export function makePostgresBlockRepository({ db = blockDb } = {}) {
  return delegate(BlockRepositoryPort, db);
}
