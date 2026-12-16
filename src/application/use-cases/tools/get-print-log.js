/** One logged print. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { toolsMapper } from '../../mappers/index.js';

export function makeGetPrintLog({ printLogRepository }) {
  return withDomainErrors(async function getPrintLog({ logId, userId }) {
    const row = await printLogRepository.findById(logId, userId);
    if (!row) throw new NotFoundError('Print log');
    return toolsMapper.toApiPrintLog(row);
  });
}
