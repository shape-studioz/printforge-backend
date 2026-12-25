/**
 * Leave a community — unless you are its last owner.
 *
 * A room with no owner cannot approve anyone, cannot remove anything and cannot be
 * handed on. The rule lives in the domain (`assertCanLeave`), so the admin tools cannot
 * strand a room either.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertCanLeave } from '../../../domain/entities/community.entity.js';
import { MembershipStatus } from '../../../domain/constants/community.js';
import { communityMapper } from '../../mappers/index.js';

export function makeLeaveCommunity({ communityRepository, conversationRepository, transaction }) {
  return withDomainErrors(async function leaveCommunity({ communityId, userId }) {
    const row = await communityRepository.findById(communityId, userId);
    if (!row) throw new NotFoundError('Community');

    const membership = await communityRepository.getMembership({ communityId, userId });
    if (!membership) {
      const community = communityMapper.toDomainCommunity(row);
      return { communityId, status: null, members: community.memberCount };
    }

    assertCanLeave({ membership, ownerCount: await communityRepository.countOwners(communityId) });

    const counts = await transaction.run(async () => {
      await conversationRepository.leaveCommunityRoom({ communityId, userId });
      const removed = await communityRepository.removeMember({ communityId, userId });
      if (!removed || membership.status !== MembershipStatus.ACTIVE) return null;
      return communityRepository.adjustCounters(communityId, { members: -1 });
    });

    return {
      communityId,
      status: null,
      members: counts?.member_count ?? communityMapper.toDomainCommunity(row).memberCount,
    };
  });
}
