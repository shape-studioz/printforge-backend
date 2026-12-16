/**
 * A community's members, owners and moderators first.
 *
 * `status` is staff-only for anything but `active`: the pending queue is a list of
 * people who asked and have not been let in, and showing it to the room would make a
 * rejection public.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertCanRead, assertCanModerate } from '../../../domain/entities/community.entity.js';
import { MembershipStatus } from '../../../domain/constants/community.js';
import { buildPage } from '../../common/pagination/keyset-cursor.js';
import { communityMapper } from '../../mappers/index.js';

export function makeListMembers({ communityRepository }) {
  return withDomainErrors(async function listMembers({
    communityId,
    status = MembershipStatus.ACTIVE,
    user = null,
    limit = 20,
    cursor = null,
  }) {
    const viewerId = user?.id ?? null;
    const row = await communityRepository.findById(communityId, viewerId);
    if (!row) throw new NotFoundError('Community');

    const community = communityMapper.toDomainCommunity(row);
    const membership = communityMapper.toMembership(row);

    assertCanRead({ community, membership, user });
    if (status !== MembershipStatus.ACTIVE) {
      assertCanModerate({ community, membership, user });
    }

    const rows = await communityRepository.listMembers({
      communityId,
      status,
      viewerId,
      limit: limit + 1,
      cursor,
    });
    const { items, nextCursor } = buildPage(rows, limit, (r) => ({ createdAt: r.created_at, id: r.id }));
    return { items: items.map((r) => communityMapper.toApiMember(r, { viewerId })), nextCursor };
  });
}
