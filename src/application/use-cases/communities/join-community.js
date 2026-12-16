/**
 * Join, or ask to.
 *
 * An `open` room admits you; a `request` room files you in the moderators' queue. A
 * banned person gets a flat refusal and no new row — the ban row is deliberately left
 * in place, because deleting it would let them walk back in by tapping Join again.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { MembershipStatus, MemberRole } from '../../../domain/constants/community.js';
import { communityMapper } from '../../mappers/index.js';

export function makeJoinCommunity({ communityRepository, transaction }) {
  return withDomainErrors(async function joinCommunity({ communityId, userId }) {
    const row = await communityRepository.findById(communityId, userId);
    if (!row) throw new NotFoundError('Community');

    const community = communityMapper.toDomainCommunity(row);
    const existing = await communityRepository.getMembership({ communityId, userId });

    if (existing?.status === MembershipStatus.BANNED) {
      throw new ForbiddenError('You cannot join that community.', 'COMMUNITY_BANNED');
    }
    if (existing?.status === MembershipStatus.ACTIVE) {
      return { communityId, status: MembershipStatus.ACTIVE, members: community.memberCount };
    }

    const status = community.needsApproval() ? MembershipStatus.PENDING : MembershipStatus.ACTIVE;

    const counts = await transaction.run(async () => {
      if (existing) {
        await communityRepository.setMembership({ communityId, userId, status });
      } else {
        await communityRepository.addMember({
          communityId,
          userId,
          role: MemberRole.MEMBER,
          status,
        });
      }
      // A pending request is not a member, and must not move the count. A room showing
      // 40 members with 12 of them still waiting is a lie the moderators would have to
      // explain.
      if (status !== MembershipStatus.ACTIVE) return null;
      return communityRepository.adjustCounters(communityId, { members: 1 });
    });

    return {
      communityId,
      status,
      members: counts?.member_count ?? community.memberCount,
    };
  });
}
