/**
 * The cache validator for one catalog: its version.
 *
 * A single stored integer per catalog means one bump invalidates every client at once,
 * with no content hashing and no guessing at a TTL.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeGetCatalogEtag({ catalogRepository }) {
  return withDomainErrors(async function getCatalogEtag({ catalog }) {
    const row = await catalogRepository.getVersion(catalog);
    return row ? `W/"${catalog}-${row.version}"` : null;
  });
}
