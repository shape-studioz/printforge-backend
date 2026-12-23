/** The communities group's composition root. */
import { makeCreateCommunity } from './create-community.js';
import { makeGetCommunity } from './get-community.js';
import { makeListCommunities } from './list-communities.js';
import { makeListMyCommunities } from './list-my-communities.js';
import { makeUpdateCommunity } from './update-community.js';
import { makeDeleteCommunity } from './delete-community.js';
import { makeJoinCommunity } from './join-community.js';
import { makeLeaveCommunity } from './leave-community.js';
import { makeListMembers } from './list-members.js';
import { makeSetMembership } from './set-membership.js';
import { makeListCommunityPosts } from './list-community-posts.js';

export function makeCommunityUseCases({
  communityRepository,
  postRepository,
  userRepository,
  auditRepository,
  transaction,
  notify,
  publicUrl,
}) {
  return {
    createCommunity: makeCreateCommunity({ communityRepository, auditRepository, transaction }),
    getCommunity: makeGetCommunity({ communityRepository }),
    listCommunities: makeListCommunities({ communityRepository }),
    listMyCommunities: makeListMyCommunities({ communityRepository }),
    updateCommunity: makeUpdateCommunity({ communityRepository }),
    deleteCommunity: makeDeleteCommunity({ communityRepository, auditRepository }),
    joinCommunity: makeJoinCommunity({ communityRepository, userRepository, transaction, notify }),
    leaveCommunity: makeLeaveCommunity({ communityRepository, transaction }),
    listMembers: makeListMembers({ communityRepository }),
    setMembership: makeSetMembership({ communityRepository, auditRepository, transaction, notify }),
    listCommunityPosts: makeListCommunityPosts({ communityRepository, postRepository, publicUrl }),
  };
}
