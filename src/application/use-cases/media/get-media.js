/**
 * One asset.
 *
 * Committed media is public once it is attached to public content; a pending upload is
 * only visible to the person who started it, and to everyone else it is a 404 rather
 * than a 403 — "this id exists but you may not see it" is still an answer.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { MediaStatus } from '../../../domain/constants/media.js';
import { mediaMapper } from '../../mappers/index.js';

export function makeGetMedia({ mediaRepository, storage }) {
  return withDomainErrors(async function getMedia({ mediaId, viewerId = null }) {
    const asset = await mediaRepository.findById(mediaId);
    if (!asset) throw new NotFoundError('Media');
    if (asset.status !== MediaStatus.COMMITTED && asset.owner_id !== viewerId) throw new NotFoundError('Media');
    return mediaMapper.toApiMedia(asset, { publicUrl: (p) => storage.publicUrl(p) });
  });
}
