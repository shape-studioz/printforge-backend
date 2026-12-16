/** `/v1/media` controllers. */
import { ok, created, noContent } from '../../format-response.js';

export function makeMediaControllers({ useCases }) {
  return {
    createUpload: async (httpRequest) =>
      created(await useCases.createUpload({ ownerId: httpRequest.user.id, ...httpRequest.body }, httpRequest.context)),

    commitUpload: async (httpRequest) =>
      ok(
        await useCases.commitUpload(
          { ownerId: httpRequest.user.id, mediaId: httpRequest.params.mediaId, ...httpRequest.body },
          httpRequest.context,
        ),
      ),

    get: async (httpRequest) =>
      ok(await useCases.getMedia({ mediaId: httpRequest.params.mediaId, viewerId: httpRequest.user?.id ?? null })),

    remove: async (httpRequest) => {
      await useCases.deleteMedia(
        { ownerId: httpRequest.user.id, mediaId: httpRequest.params.mediaId },
        httpRequest.context,
      );
      return noContent();
    },
  };
}
