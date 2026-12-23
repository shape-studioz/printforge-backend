/** The social group's composition root — follows, people search, profile tabs. */
import { makeFollowUser } from './follow-user.js';
import { makeListFollowers } from './list-followers.js';
import { makeListFollowing } from './list-following.js';
import { makeSearchPeople } from './search-people.js';
import { makeListUserPosts } from './list-user-posts.js';

export function makeSocialUseCases({
  followRepository,
  userRepository,
  postRepository,
  answerRepository,
  auditRepository,
  transaction,
  notify,
  publicUrl,
}) {
  return {
    followUser: makeFollowUser({ followRepository, userRepository, auditRepository, transaction, notify }),
    listFollowers: makeListFollowers({ followRepository }),
    listFollowing: makeListFollowing({ followRepository }),
    searchPeople: makeSearchPeople({ userRepository }),
    listUserPosts: makeListUserPosts({ postRepository, answerRepository, publicUrl }),
  };
}
