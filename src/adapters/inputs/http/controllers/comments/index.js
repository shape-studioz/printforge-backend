/** `/v1/posts/:postId/comments` and `/v1/comments/:commentId`. */
import { ok, created, noContent, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makeCommentControllers({ useCases }) {
  return {
    create: async (httpRequest) =>
      created(
        await useCases.createComment({
          postId: httpRequest.params.postId,
          authorId: httpRequest.user.id,
          ...httpRequest.body,
        }),
      ),

    list: async (httpRequest) => {
      const result = await useCases.listComments({
        postId: httpRequest.params.postId,
        answerId: httpRequest.query.answerId ?? null,
        viewerId: httpRequest.user?.id ?? null,
        limit: httpRequest.query.limit,
        cursor: decodeCursor(httpRequest.query.cursor),
      });
      return page(result.items, { nextCursor: result.nextCursor });
    },

    update: async (httpRequest) =>
      ok(
        await useCases.updateComment({
          commentId: httpRequest.params.commentId,
          user: httpRequest.user,
          body: httpRequest.body.body,
        }),
      ),

    remove: async (httpRequest) => {
      await useCases.deleteComment(
        { commentId: httpRequest.params.commentId, user: httpRequest.user },
        httpRequest.context,
      );
      return noContent();
    },

    setLike: async (httpRequest) =>
      ok(
        await useCases.setCommentLike({
          commentId: httpRequest.params.commentId,
          userId: httpRequest.user.id,
          liked: httpRequest.body.liked,
        }),
      ),
  };
}
