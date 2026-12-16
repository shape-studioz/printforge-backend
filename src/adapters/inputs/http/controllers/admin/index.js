/** `/v1/admin` — the queue, and the two decisions that close it. */
import { ok, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makeAdminControllers({ useCases }) {
  return {
    listReports: async (httpRequest) => {
      const result = await useCases.listReports({
        status: httpRequest.query.status ?? null,
        targetType: httpRequest.query.targetType ?? null,
        reason: httpRequest.query.reason ?? null,
        limit: httpRequest.query.limit,
        cursor: decodeCursor(httpRequest.query.cursor),
      });
      return page(result.items, { nextCursor: result.nextCursor });
    },

    getReport: async (httpRequest) =>
      ok(await useCases.getReport({ reportId: httpRequest.params.reportId })),

    claimReport: async (httpRequest) =>
      ok(await useCases.claimReport({ reportId: httpRequest.params.reportId, moderator: httpRequest.user })),

    resolveReport: async (httpRequest) =>
      ok(
        await useCases.resolveReport(
          {
            reportId: httpRequest.params.reportId,
            moderator: httpRequest.user,
            ...httpRequest.body,
          },
          httpRequest.context,
        ),
      ),

    restoreContent: async (httpRequest) =>
      ok(
        await useCases.restoreContent(
          { moderator: httpRequest.user, ...httpRequest.body },
          httpRequest.context,
        ),
      ),

    suspendUser: async (httpRequest) =>
      ok(
        await useCases.suspendUser(
          {
            moderator: httpRequest.user,
            targetUserId: httpRequest.params.userId,
            ...httpRequest.body,
          },
          httpRequest.context,
        ),
      ),

    unsuspendUser: async (httpRequest) =>
      ok(
        await useCases.unsuspendUser(
          { moderator: httpRequest.user, targetUserId: httpRequest.params.userId },
          httpRequest.context,
        ),
      ),

    listAuditLogs: async (httpRequest) => ok(await useCases.listAuditLogs(httpRequest.query)),
  };
}
