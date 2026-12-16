/** Every filament and resin, optionally narrowed to one technology. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { catalogMapper } from '../../mappers/index.js';

export function makeListCatalogMaterials({ catalogRepository }) {
  return withDomainErrors(async function listCatalogMaterials({ tech } = {}) {
    const rows = await catalogRepository.listMaterials({ technology: tech || null });
    return rows.map(catalogMapper.toApiMaterial);
  });
}
