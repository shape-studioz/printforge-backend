/** `/v1/reports` and the block switches — what any signed-in person can do. */
import { ok, created, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makeModerationControllers({ useCases }) {
  return {
    createReport: async (httpRequest) =>
      created(
        await useCases.createReport(
          { user: httpRequest.user, ...httpRequest.body },
          httpRequest.context,
        ),
      ),

    listMyReports: async (httpRequest) => {
      const result = await useCases.listMyReports({
        userId: httpRequest.user.id,
        limit: httpRequest.query.limit,
        cursor: decodeCursor(httpRequest.query.cursor),
      });
      return page(result.items, { nextCursor: result.nextCursor });
    },

    setBlock: async (httpRequest) => {
      const target = { user: httpRequest.user, targetUserId: httpRequest.params.id };
      if (httpRequest.body.blocked) {
        return ok(
          await useCases.blockUser(
            { ...target, reason: httpRequest.body.reason ?? null },
            httpRequest.context,
          ),
        );
      }
      return ok(await useCases.unblockUser(target, httpRequest.context));
    },

    listBlocked: async (httpRequest) => {
      const result = await useCases.listBlocked({
        userId: httpRequest.user.id,
        limit: httpRequest.query.limit,
        cursor: decodeCursor(httpRequest.query.cursor),
      });
      return page(result.items, { nextCursor: result.nextCursor });
    },
  };
}
