/**
 * The cheap poll.
 *
 * The app asks this on launch and only re-downloads a catalog whose version moved.
 * 543 printers is ~60 KB; not sending it is the difference between an instant printer
 * picker and a spinner on a train.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { catalogMapper } from '../../mappers/index.js';

export function makeGetCatalogVersions({ catalogRepository }) {
  return withDomainErrors(async function getCatalogVersions() {
    return catalogMapper.toApiVersions(await catalogRepository.getVersions());
  });
}
