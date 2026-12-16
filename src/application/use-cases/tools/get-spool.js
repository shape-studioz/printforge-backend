/** One spool. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { toolsMapper } from '../../mappers/index.js';

export function makeGetSpool({ spoolRepository }) {
  return withDomainErrors(async function getSpool({ spoolId, userId }) {
    const row = await spoolRepository.findById(spoolId, userId);
    if (!row) throw new NotFoundError('Spool');
    return toolsMapper.toApiSpool(row);
  });
}
