/** Who follows this person, newest first, each card carrying the viewer's own follow state. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { assertCanViewProfile } from './profile-access.js';
import { userMapper } from '../../mappers/index.js';

export function makeListFollowers({ followRepository, userRepository }) {
  return withDomainErrors(async function listFollowers({ userId, viewerId = null, limit = 20, cursor = null }) {
    await assertCanViewProfile({ userRepository, userId, viewerId });
    const rows = await followRepository.listFollowers({ userId, viewerId, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({ createdAt: row.created_at, id: row.id }));
    return { items: items.map((row) => userMapper.toApiUserCard(row, { viewerId })), nextCursor };
  });
}
