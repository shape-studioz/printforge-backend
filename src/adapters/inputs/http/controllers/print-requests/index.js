/** `/v1/print-requests`. */
import { ok, created, noContent, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makePrintRequestControllers({ useCases }) {
  const paged = (result) => page(result.items, { nextCursor: result.nextCursor });
  const viewer = (httpRequest) => httpRequest.user?.id ?? null;

  return {
    create: async (httpRequest) =>
      created(
        await useCases.createPrintRequest({ ...httpRequest.body, requesterId: httpRequest.user.id }),
      ),

    get: async (httpRequest) =>
      ok(
        await useCases.getPrintRequest({
          requestId: httpRequest.params.requestId,
          viewerId: viewer(httpRequest),
        }),
      ),

    list: async (httpRequest) => {
      const { cursor, ...filter } = httpRequest.query;
      return paged(
        await useCases.listPrintRequests({
          ...filter,
          viewerId: viewer(httpRequest),
          cursor: decodeCursor(cursor),
        }),
      );
    },

    listMine: async (httpRequest) =>
      paged(
        await useCases.listMyPrintRequests({
          userId: httpRequest.user.id,
          role: httpRequest.query.role,
          status: httpRequest.query.status,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    update: async (httpRequest) =>
      ok(
        await useCases.updatePrintRequest({
          requestId: httpRequest.params.requestId,
          user: httpRequest.user,
          fields: httpRequest.body,
        }),
      ),

    cancel: async (httpRequest) => {
      await useCases.cancelPrintRequest(
        { requestId: httpRequest.params.requestId, user: httpRequest.user },
        httpRequest.context,
      );
      return noContent();
    },

    setStatus: async (httpRequest) =>
      ok(
        await useCases.setRequestStatus(
          {
            requestId: httpRequest.params.requestId,
            user: httpRequest.user,
            status: httpRequest.body.status,
          },
          httpRequest.context,
        ),
      ),

    createOffer: async (httpRequest) =>
      created(
        await useCases.makeOffer({
          requestId: httpRequest.params.requestId,
          makerId: httpRequest.user.id,
          ...httpRequest.body,
        }),
      ),

    listOffers: async (httpRequest) =>
      paged(
        await useCases.listOffers({
          requestId: httpRequest.params.requestId,
          user: httpRequest.user,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    listMyOffers: async (httpRequest) =>
      paged(
        await useCases.listMyOffers({
          makerId: httpRequest.user.id,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    acceptOffer: async (httpRequest) =>
      ok(
        await useCases.acceptOffer(
          { offerId: httpRequest.params.offerId, user: httpRequest.user },
          httpRequest.context,
        ),
      ),

    respondToOffer: async (httpRequest) =>
      ok(
        await useCases.respondToOffer({
          offerId: httpRequest.params.offerId,
          user: httpRequest.user,
          action: httpRequest.body.action,
        }),
      ),
  };
}
