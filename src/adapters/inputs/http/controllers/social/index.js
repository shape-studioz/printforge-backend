/** Follows, people search, and the public profile tabs. */
import { ok, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makeSocialControllers({ useCases }) {
  const paged = (result) => page(result.items, { nextCursor: result.nextCursor });
  const viewer = (httpRequest) => httpRequest.user?.id ?? null;

  return {
    setFollow: async (httpRequest) =>
      ok(
        await useCases.followUser(
          {
            followerId: httpRequest.user.id,
            followeeId: httpRequest.params.id,
            following: httpRequest.body.following,
          },
          httpRequest.context,
        ),
      ),

    listFollowers: async (httpRequest) =>
      paged(
        await useCases.listFollowers({
          userId: httpRequest.params.id,
          viewerId: viewer(httpRequest),
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    listFollowing: async (httpRequest) =>
      paged(
        await useCases.listFollowing({
          userId: httpRequest.params.id,
          viewerId: viewer(httpRequest),
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    searchPeople: async (httpRequest) =>
      paged(
        await useCases.searchPeople({
          q: httpRequest.query.q,
          viewerId: viewer(httpRequest),
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    listUserPosts: async (httpRequest) =>
      paged(
        await useCases.listUserPosts({
          userId: httpRequest.params.id,
          tab: httpRequest.query.tab,
          viewerId: viewer(httpRequest),
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),
  };
}
