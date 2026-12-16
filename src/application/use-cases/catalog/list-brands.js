/** Brands with model counts — the first screen of the printer picker. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { catalogMapper } from '../../mappers/index.js';

export function makeListBrands({ catalogRepository }) {
  return withDomainErrors(async function listBrands() {
    const rows = await catalogRepository.listBrands();
    return rows.map(catalogMapper.toApiBrand);
  });
}
