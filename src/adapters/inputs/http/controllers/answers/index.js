/** `/v1/posts/:postId/answers` and `/v1/answers/:answerId`. */
import { ok, created, noContent, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makeAnswerControllers({ useCases }) {
  return {
    create: async (httpRequest) =>
      created(
        await useCases.createAnswer({
          postId: httpRequest.params.postId,
          authorId: httpRequest.user.id,
          ...httpRequest.body,
        }),
      ),

    list: async (httpRequest) => {
      const result = await useCases.listAnswers({
        postId: httpRequest.params.postId,
        sort: httpRequest.query.sort,
        viewerId: httpRequest.user?.id ?? null,
        limit: httpRequest.query.limit,
        cursor: decodeCursor(httpRequest.query.cursor),
      });
      return page(result.items, { nextCursor: result.nextCursor });
    },

    update: async (httpRequest) =>
      ok(
        await useCases.updateAnswer({
          answerId: httpRequest.params.answerId,
          user: httpRequest.user,
          body: httpRequest.body.body,
        }),
      ),

    remove: async (httpRequest) => {
      await useCases.deleteAnswer(
        { answerId: httpRequest.params.answerId, user: httpRequest.user },
        httpRequest.context,
      );
      return noContent();
    },

    vote: async (httpRequest) =>
      ok(
        await useCases.voteOnAnswer({
          answerId: httpRequest.params.answerId,
          userId: httpRequest.user.id,
          value: httpRequest.body.value,
        }),
      ),

    accept: async (httpRequest) =>
      ok(
        await useCases.acceptAnswer(
          {
            answerId: httpRequest.params.answerId,
            userId: httpRequest.user.id,
            accepted: httpRequest.body.accepted,
          },
          httpRequest.context,
        ),
      ),
  };
}
