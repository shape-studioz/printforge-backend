/** The comments group's composition root. */
import { makeCreateComment } from './create-comment.js';
import { makeListComments } from './list-comments.js';
import { makeUpdateComment } from './update-comment.js';
import { makeDeleteComment } from './delete-comment.js';
import { makeSetCommentLike } from './set-comment-like.js';

export function makeCommentUseCases({
  commentRepository,
  postRepository,
  answerRepository,
  auditRepository,
  transaction,
  clock,
}) {
  return {
    createComment: makeCreateComment({ commentRepository, postRepository, answerRepository, transaction }),
    listComments: makeListComments({ commentRepository }),
    updateComment: makeUpdateComment({ commentRepository, clock }),
    deleteComment: makeDeleteComment({ commentRepository, postRepository, auditRepository, transaction }),
    setCommentLike: makeSetCommentLike({ commentRepository }),
  };
}
