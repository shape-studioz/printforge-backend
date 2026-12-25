/** The social group's composition root — follows, people search, profile tabs. */
import { makeFollowUser } from './follow-user.js';
import { makeListFollowRequests, makeAnswerFollowRequest } from './follow-requests.js';
import { makeListFollowers } from './list-followers.js';
import { makeListFollowing } from './list-following.js';
import { makeSearchPeople } from './search-people.js';
import { makeListUserPosts } from './list-user-posts.js';

export function makeSocialUseCases({
  followRepository,
  userRepository,
  blockRepository,
  postRepository,
  answerRepository,
  auditRepository,
  transaction,
  notify,
  publicUrl,
}) {
  return {
    followUser: makeFollowUser({
      followRepository,
      userRepository,
      blockRepository,
      auditRepository,
      transaction,
      notify,
    }),
    listFollowRequests: makeListFollowRequests({ followRepository }),
    answerFollowRequest: makeAnswerFollowRequest({
      followRepository,
      userRepository,
      auditRepository,
      transaction,
      notify,
    }),
    listFollowers: makeListFollowers({ followRepository, userRepository }),
    listFollowing: makeListFollowing({ followRepository, userRepository }),
    searchPeople: makeSearchPeople({ userRepository }),
    listUserPosts: makeListUserPosts({ postRepository, answerRepository, publicUrl }),
  };
}
