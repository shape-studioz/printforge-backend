/**
 * Comment on a post, or on one of its answers, or reply to another comment.
 *
 * One table, three shapes, decided by which ids are set. The depth rule lives in the
 * domain (`assertCommentTarget`): one level of reply, no deeper. Deep threading is free
 * in a schema and miserable in a 400-pixel column.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makeComment, assertCommentTarget } from '../../../domain/entities/comment.entity.js';
import { assertPostIsActionable } from '../../../domain/entities/post.entity.js';
import { postMapper, commentMapper } from '../../mappers/index.js';

export function makeCreateComment({ commentRepository, postRepository, answerRepository, transaction }) {
  return withDomainErrors(async function createComment({
    postId,
    answerId = null,
    parentCommentId = null,
    authorId,
    body,
  }) {
    const postRow = await postRepository.findById(postId, authorId);
    if (!postRow) throw new NotFoundError('Post');
    assertPostIsActionable(postMapper.toDomainPost(postRow));

    // An answer id that belongs to another question would otherwise hang the comment
    // off a thread it was never written for.
    let resolvedAnswerId = answerId;
    if (answerId) {
      const answerRow = await answerRepository.findById(answerId, authorId);
      if (!answerRow || answerRow.post_id !== postId) throw new NotFoundError('Answer');
      resolvedAnswerId = answerRow.id;
    }

    if (parentCommentId) {
      const parentRow = await commentRepository.findById(parentCommentId, authorId);
      if (!parentRow) throw new NotFoundError('Comment');
      const parent = commentMapper.toDomainComment(parentRow);
      assertCommentTarget({ answerId: resolvedAnswerId, parentComment: parent, postId });
      // A reply inherits its parent's answer, so a reply made from a post-level view
      // cannot drift out of the sub-thread it is visibly part of.
      resolvedAnswerId = parent.answerId ?? resolvedAnswerId;
    }

    const comment = makeComment({
      postId,
      answerId: resolvedAnswerId,
      parentCommentId,
      authorId,
      body,
    });

    const created = await transaction.run(async () => {
      const row = await commentRepository.create({
        postId: comment.postId,
        answerId: comment.answerId,
        parentCommentId: comment.parentCommentId,
        authorId: comment.authorId,
        body: comment.body,
      });
      await postRepository.adjustCounters(postId, { comments: 1 });
      return row;
    });

    return commentMapper.toApiComment(await commentRepository.findById(created.id, authorId), { viewerId: authorId });
  });
}
