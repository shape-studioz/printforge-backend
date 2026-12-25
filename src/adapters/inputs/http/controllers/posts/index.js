/**
 * `/v1/posts`, `/v1/feed`, `/v1/explore`, `/v1/fixes` and the saved/activity lists.
 *
 * Reads take `optionalAuth`: a signed-out visitor sees the same post, only the `viewer`
 * block changes. Everything that writes takes `requireAuth`, so `httpRequest.user` is
 * never checked here — the middleware already answered 401 if it was missing.
 */
import { ok, created, noContent, page } from '../../format-response.js';
import { decodeCursor } from '../../../../../application/common/pagination/keyset-cursor.js';

export function makePostControllers({ useCases }) {
  const viewer = (httpRequest) => httpRequest.user?.id ?? null;

  const paged = (result) => page(result.items, { nextCursor: result.nextCursor });

  return {
    create: async (httpRequest) =>
      created(
        await useCases.createPost({ authorId: httpRequest.user.id, ...httpRequest.body }, httpRequest.context),
      ),

    get: async (httpRequest) =>
      ok(await useCases.getPost({ postId: httpRequest.params.postId, viewerId: viewer(httpRequest) })),

    list: async (httpRequest) => {
      const { cursor, ...filter } = httpRequest.query;
      return paged(
        await useCases.listPosts({ ...filter, viewerId: viewer(httpRequest), cursor: decodeCursor(cursor) }),
      );
    },

    feed: async (httpRequest) =>
      paged(
        await useCases.getMyFeed({
          viewerId: httpRequest.user.id,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    update: async (httpRequest) =>
      ok(
        await useCases.updatePost({
          postId: httpRequest.params.postId,
          user: httpRequest.user,
          fields: httpRequest.body,
        }),
      ),

    remove: async (httpRequest) => {
      await useCases.deletePost(
        { postId: httpRequest.params.postId, user: httpRequest.user },
        httpRequest.context,
      );
      return noContent();
    },

    setLike: async (httpRequest) =>
      ok(
        await useCases.setPostLike({
          postId: httpRequest.params.postId,
          userId: httpRequest.user.id,
          liked: httpRequest.body.liked,
        }),
      ),

    setSave: async (httpRequest) =>
      ok(
        await useCases.setPostSave({
          postId: httpRequest.params.postId,
          userId: httpRequest.user.id,
          saved: httpRequest.body.saved,
        }),
      ),

    recordView: async (httpRequest) => {
      await useCases.recordPostView({ postId: httpRequest.params.postId, userId: httpRequest.user.id });
      return noContent();
    },

    listSaved: async (httpRequest) =>
      paged(
        await useCases.listSavedPosts({
          viewerId: httpRequest.user.id,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    listActivity: async (httpRequest) =>
      paged(
        await useCases.listMyActivity({
          userId: httpRequest.user.id,
          filter: httpRequest.query.filter,
          limit: httpRequest.query.limit,
          cursor: decodeCursor(httpRequest.query.cursor),
        }),
      ),

    // A short, ranked library rather than a paged list: it is a shelf of the best
    // answers, and page nine of it would be nobody's screen.
    listFixes: async (httpRequest) =>
      ok(await useCases.listFixes({ ...httpRequest.query, viewerId: viewer(httpRequest) })),

    /**
     * Shown while someone is still typing their question. Finding the answer before the
     * question is posted is the single best thing this API can do for a new user — and
     * it keeps the same question off the front page for the fortieth time.
     */
    similar: async (httpRequest) => 
      ok(await useCases.findSimilarSolved({ ...httpRequest.query, viewerId: viewer(httpRequest) })),

    trendingTags: async (httpRequest) =>
      ok(await useCases.listTrendingTags({ days: httpRequest.query.days, limit: httpRequest.query.limit })),
  };
}
