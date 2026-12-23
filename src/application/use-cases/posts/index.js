/** The posts group's composition root. */
import { makeCreatePost } from './create-post.js';
import { makeGetPost } from './get-post.js';
import { makeListPosts } from './list-posts.js';
import { makeGetMyFeed } from './get-my-feed.js';
import { makeUpdatePost } from './update-post.js';
import { makeDeletePost } from './delete-post.js';
import { makeSetPostLike } from './set-post-like.js';
import { makeSetPostSave } from './set-post-save.js';
import { makeRecordPostView } from './record-post-view.js';
import { makeListSavedPosts } from './list-saved-posts.js';
import { makeListMyActivity } from './list-my-activity.js';
import { makeListFixes } from './list-fixes.js';
import { makeFindSimilarSolved } from './find-similar-solved.js';
import { makeListTrendingTags } from './list-trending-tags.js';

export function makePostUseCases({
  postRepository,
  catalogRepository,
  userRepository,
  communityRepository,
  auditRepository,
  transaction,
  clock,
  media,
  notify,
}) {
  return {
    createPost: makeCreatePost({
      postRepository,
      catalogRepository,
      userRepository,
      communityRepository,
      transaction,
      attachMedia: media.attachMedia,
      listEntityMedia: media.listEntityMedia,
    }),
    getPost: makeGetPost({ postRepository, listEntityMedia: media.listEntityMedia }),
    listPosts: makeListPosts({ postRepository, publicUrl: media.publicUrl }),
    getMyFeed: makeGetMyFeed({ postRepository, publicUrl: media.publicUrl }),
    updatePost: makeUpdatePost({ postRepository, clock, listEntityMedia: media.listEntityMedia }),
    deletePost: makeDeletePost({
      postRepository,
      userRepository,
      auditRepository,
      communityRepository,
      transaction,
      removeEntityMedia: media.removeEntityMedia,
    }),

    setPostLike: makeSetPostLike({ postRepository, userRepository, transaction, notify }),
    setPostSave: makeSetPostSave({ postRepository, transaction }),
    recordPostView: makeRecordPostView({ postRepository, transaction }),

    listSavedPosts: makeListSavedPosts({ postRepository, publicUrl: media.publicUrl }),
    listMyActivity: makeListMyActivity({ postRepository }),
    listFixes: makeListFixes({ postRepository, publicUrl: media.publicUrl }),
    findSimilarSolved: makeFindSimilarSolved({ postRepository }),
    listTrendingTags: makeListTrendingTags({ postRepository }),
  };
}
