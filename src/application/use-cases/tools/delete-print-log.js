/** Remove a logged print. Soft, so a spool's ledger still points at something. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeDeletePrintLog({ printLogRepository }) {
  return withDomainErrors(async function deletePrintLog({ logId, userId }) {
    const deleted = await printLogRepository.softDelete(logId, userId);
    if (!deleted) throw new NotFoundError('Print log');
    return { id: logId, deleted: true };
  });
}
