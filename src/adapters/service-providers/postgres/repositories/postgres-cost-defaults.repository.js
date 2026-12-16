/** The Postgres side of `CostDefaultsRepositoryPort`. */
import { CostDefaultsRepositoryPort } from '../../../../application/repositories/cost-defaults.repository.js';
import { costDefaultsDb } from '../data-access/cost-defaults.db.js';
import { delegate } from './delegate.js';

export function makePostgresCostDefaultsRepository({ db = costDefaultsDb } = {}) {
  return delegate(CostDefaultsRepositoryPort, db);
}
