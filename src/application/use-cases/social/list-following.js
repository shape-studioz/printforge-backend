/** Who this person follows. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { assertCanViewProfile } from './profile-access.js';
import { userMapper } from '../../mappers/index.js';

export function makeListFollowing({ followRepository, userRepository }) {
  return withDomainErrors(async function listFollowing({ userId, viewerId = null, limit = 20, cursor = null }) {
    await assertCanViewProfile({ userRepository, userId, viewerId });
    const rows = await followRepository.listFollowing({ userId, viewerId, limit: limit + 1, cursor });
    const { items, nextCursor } = buildPage(rows, limit, (row) => ({ createdAt: row.created_at, id: row.id }));
    return { items: items.map((row) => userMapper.toApiUserCard(row, { viewerId })), nextCursor };
  });
}
