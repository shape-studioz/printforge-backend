/** The machines on someone's profile, in the order they arranged them. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { userMapper } from '../../mappers/index.js';

export function makeListOwnedPrinters({ userRepository }) {
  return withDomainErrors(async function listOwnedPrinters({ userId }) {
    const rows = await userRepository.listOwnedPrinters(userId);
    return rows.map(userMapper.toApiOwnedPrinter);
  });
}
