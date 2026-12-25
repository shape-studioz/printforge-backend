/**
 * Walk into a community's chat room.
 *
 * The room is created the first time anyone opens it, and a member joins it by opening it.
 * Nobody is added in bulk when they join the community, so a room of thousands costs
 * nothing until it is used. Membership is checked here; leaving, removal and a ban all
 * end the participation (`leaveCommunityRoom`), which is what later reads and sends check.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { MembershipStatus } from '../../../domain/constants/community.js';
import { conversationMapper } from '../../mappers/index.js';

export function makeOpenCommunityChat({ conversationRepository, communityRepository }) {
  return withDomainErrors(async function openCommunityChat({ communityId, userId }) {
    const community = await communityRepository.findById(communityId, userId);
    if (!community) throw new NotFoundError('Community');
    if (community.viewer_status !== MembershipStatus.ACTIVE) {
      throw new ForbiddenError('Join the community to chat in it.', 'NOT_COMMUNITY_MEMBER');
    }

    let room = await conversationRepository.findCommunityRoom(communityId);
    if (!room) {
      await conversationRepository.createCommunityRoom({ communityId, createdBy: userId });
      room = await conversationRepository.findCommunityRoom(communityId);
    }

    await conversationRepository.addParticipants({ conversationId: room.id, userIds: [userId] });

    return {
      ...conversationMapper.toApiConversation(await conversationRepository.findById(room.id, userId), {
        viewerId: userId,
      }),
      online: community.online_count,
    };
  });
}
