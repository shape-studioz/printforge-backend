/** `/v1/tools` — the print log, the filament shelf and the cost calculator. */
import { ok, created, noContent, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makeToolControllers({ useCases }) {
  return {
    createLog: async (httpRequest) =>
      created(await useCases.createPrintLog({ userId: httpRequest.user.id, ...httpRequest.body })),

    listLogs: async (httpRequest) => {
      const result = await useCases.listPrintLogs({
        userId: httpRequest.user.id,
        result: httpRequest.query.result ?? null,
        printerRowId: httpRequest.query.printerRowId ?? null,
        spoolId: httpRequest.query.spoolId ?? null,
        limit: httpRequest.query.limit,
        cursor: decodeCursor(httpRequest.query.cursor),
      });
      return page(result.items, { nextCursor: result.nextCursor });
    },

    getLog: async (httpRequest) =>
      ok(await useCases.getPrintLog({ logId: httpRequest.params.logId, userId: httpRequest.user.id })),

    updateLog: async (httpRequest) =>
      ok(
        await useCases.updatePrintLog({
          logId: httpRequest.params.logId,
          userId: httpRequest.user.id,
          fields: httpRequest.body,
        }),
      ),

    deleteLog: async (httpRequest) => {
      await useCases.deletePrintLog({ logId: httpRequest.params.logId, userId: httpRequest.user.id });
      return noContent();
    },

    summary: async (httpRequest) =>
      ok(await useCases.getPrintSummary({ userId: httpRequest.user.id, days: httpRequest.query.days ?? null })),

    createSpool: async (httpRequest) =>
      created(await useCases.createSpool({ userId: httpRequest.user.id, ...httpRequest.body })),

    listSpools: async (httpRequest) => {
      const result = await useCases.listSpools({
        userId: httpRequest.user.id,
        filter: httpRequest.query.filter,
        materialId: httpRequest.query.materialId ?? null,
        limit: httpRequest.query.limit,
        cursor: decodeCursor(httpRequest.query.cursor),
      });
      return page(result.items, { nextCursor: result.nextCursor });
    },

    getSpool: async (httpRequest) =>
      ok(await useCases.getSpool({ spoolId: httpRequest.params.spoolId, userId: httpRequest.user.id })),

    updateSpool: async (httpRequest) =>
      ok(
        await useCases.updateSpool({
          spoolId: httpRequest.params.spoolId,
          userId: httpRequest.user.id,
          fields: httpRequest.body,
        }),
      ),

    deleteSpool: async (httpRequest) => {
      await useCases.deleteSpool({ spoolId: httpRequest.params.spoolId, userId: httpRequest.user.id });
      return noContent();
    },

    setSpoolFinished: async (httpRequest) =>
      ok(
        await useCases.setSpoolFinished({
          spoolId: httpRequest.params.spoolId,
          userId: httpRequest.user.id,
          finished: httpRequest.body.finished,
        }),
      ),

    recordUsage: async (httpRequest) =>
      created(
        await useCases.recordSpoolUsage({
          spoolId: httpRequest.params.spoolId,
          userId: httpRequest.user.id,
          ...httpRequest.body,
        }),
      ),

    listUsage: async (httpRequest) => {
      const result = await useCases.listSpoolUsage({
        spoolId: httpRequest.params.spoolId,
        userId: httpRequest.user.id,
        limit: httpRequest.query.limit,
        cursor: decodeCursor(httpRequest.query.cursor),
      });
      return page(result.items, { nextCursor: result.nextCursor });
    },

    getCostDefaults: async (httpRequest) =>
      ok(await useCases.getCostDefaults({ userId: httpRequest.user.id })),

    updateCostDefaults: async (httpRequest) =>
      ok(await useCases.updateCostDefaults({ userId: httpRequest.user.id, ...httpRequest.body })),

    estimate: async (httpRequest) =>
      ok(await useCases.estimatePrintCost({ userId: httpRequest.user.id, ...httpRequest.query })),
  };
}
