/** One printer by id. A retired model is still readable; an inactive row is not. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { catalogMapper } from '../../mappers/index.js';

export function makeGetPrinter({ catalogRepository }) {
  return withDomainErrors(async function getPrinter({ id }) {
    const row = await catalogRepository.findPrinterById(id);
    if (!row || !row.is_active) throw new NotFoundError('Printer');
    return catalogMapper.toApiPrinter(row);
  });
}
