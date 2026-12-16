/** Remove a spool from the shelf. Soft, so the logs that cite it still read. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeDeleteSpool({ spoolRepository }) {
  return withDomainErrors(async function deleteSpool({ spoolId, userId }) {
    const deleted = await spoolRepository.softDelete(spoolId, userId);
    if (!deleted) throw new NotFoundError('Spool');
    return { id: spoolId, deleted: true };
  });
}
