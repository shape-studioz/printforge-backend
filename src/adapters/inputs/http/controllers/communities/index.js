/** `/v1/communities`. */
import { ok, created, noContent, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makeCommunityControllers({ useCases }) {
  const paged = (result) => page(result.items, { nextCursor: result.nextCursor });
  const viewer = (httpRequest) => httpRequest.user?.id ?? null;

  return {
    create: async (httpRequest) =>
      created(
        await useCases.createCommunity(
          { ...httpRequest.body, createdBy: httpRequest.user.id },
          httpRequest.context,
        ),
      ),

    get: async (httpRequest) =>
      ok(
        await useCases.getCommunity({
          idOrSlug: httpRequest.params.idOrSlug,
          viewerId: viewer(httpRequest),
        }),
      ),

    list: async (httpRequest) => {
      const { cursor, ...filter } = httpRequest.query;
      return paged(
        await useCases.listCommunities({ ...filter, viewerId: viewer(httpRequest), cursor: decodeCursor(cursor) }),
      );
    },

    listMine: async (httpRequest) =>
      paged(
        await useCases.listMyCommunities({
          userId: httpRequest.user.id,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    update: async (httpRequest) =>
      ok(
        await useCases.updateCommunity({
          communityId: httpRequest.params.communityId,
          user: httpRequest.user,
          fields: httpRequest.body,
        }),
      ),

    remove: async (httpRequest) => {
      await useCases.deleteCommunity(
        { communityId: httpRequest.params.communityId, user: httpRequest.user },
        httpRequest.context,
      );
      return noContent();
    },

    join: async (httpRequest) =>
      ok(await useCases.joinCommunity({ communityId: httpRequest.params.communityId, userId: httpRequest.user.id })),

    leave: async (httpRequest) =>
      ok(await useCases.leaveCommunity({ communityId: httpRequest.params.communityId, userId: httpRequest.user.id })),

    listMembers: async (httpRequest) =>
      paged(
        await useCases.listMembers({
          communityId: httpRequest.params.communityId,
          status: httpRequest.query.status,
          user: httpRequest.user ?? null,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    setMembership: async (httpRequest) =>
      ok(
        await useCases.setMembership(
          {
            communityId: httpRequest.params.communityId,
            userId: httpRequest.params.userId,
            actor: httpRequest.user,
            ...httpRequest.body,
          },
          httpRequest.context,
        ),
      ),

    listPosts: async (httpRequest) =>
      paged(
        await useCases.listCommunityPosts({
          communityId: httpRequest.params.communityId,
          user: httpRequest.user ?? null,
          sort: httpRequest.query.sort,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),
  };
}
