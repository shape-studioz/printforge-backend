/** `CatalogRepositoryPort`, backed by Postgres. */
import { CatalogRepositoryPort } from '../../../../application/repositories/catalog.repository.js';
import { catalogDb } from '../data-access/catalog.db.js';
import { delegate } from './delegate.js';

export function makePostgresCatalogRepository({ db = catalogDb } = {}) {
  return delegate(CatalogRepositoryPort, db);
}
