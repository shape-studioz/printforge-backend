/** Change a machine's quantity, nozzle or nickname. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeUpdateOwnedPrinter({ userRepository, listOwnedPrinters }) {
  return withDomainErrors(async function updateOwnedPrinter({ userId, rowId, fields }) {
    const updated = await userRepository.updateOwnedPrinter({ userId, rowId, ...fields });
    if (!updated) throw new NotFoundError('Machine');
    return listOwnedPrinters({ userId });
  });
}
