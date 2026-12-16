/** Where this account is signed in — the "devices" screen. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { userMapper } from '../../mappers/index.js';

export function makeListSessions({ sessionRepository }) {
  return withDomainErrors(async function listSessions({ userId }) {
    const rows = await sessionRepository.listLiveSessions(userId);
    return rows.map(userMapper.toApiSession);
  });
}
