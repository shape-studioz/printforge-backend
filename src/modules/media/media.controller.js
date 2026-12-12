/** HTTP in, HTTP out. */
import { mediaService } from './media.service.js';
import { ok, created, noContent } from '../../shared/http/index.js';

export const mediaController = {
  async createUpload(req, res) {
    return created(res, await mediaService.createUpload({ ownerId: req.user.id, ...req.body }));
  },

  async commitUpload(req, res) {
    return ok(
      res,
      await mediaService.commitUpload({
        ownerId: req.user.id,
        mediaId: req.params.mediaId,
        ...req.body,
      }),
    );
  },

  async get(req, res) {
    return ok(res, await mediaService.get({ mediaId: req.params.mediaId, viewerId: req.user?.id ?? null }));
  },

  async remove(req, res) {
    await mediaService.remove({ ownerId: req.user.id, mediaId: req.params.mediaId });
    return noContent(res);
  },
};
