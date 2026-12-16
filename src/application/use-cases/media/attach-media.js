/**
 * Bind uploads to the thing they belong to.
 *
 * Called by posts, print requests and messages as they are created. Returns the assets
 * in the order the caller asked for them, and throws if any id did not attach — a post
 * that silently drops two of its five photos is worse than a rejected post, because the
 * person does not find out until later.
 *
 * The repository's `entity_id IS NULL` guard is what stops a client sending another
 * post's media ids and re-parenting someone else's photos.
 */
import { BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { mediaMapper } from '../../mappers/index.js';

export function makeAttachMedia({ mediaRepository, storage }) {
  return withDomainErrors(async function attachMedia({ ids, ownerId, entityType, entityId }) {
    if (!ids?.length) return [];

    const unique = [...new Set(ids)];
    const attached = await mediaRepository.attachToEntity({ ids: unique, ownerId, entityType, entityId });

    if (attached.length !== unique.length) {
      const found = new Set(attached.map((a) => a.id));
      const missing = unique.filter((id) => !found.has(id));
      throw new BadRequestError(
        'Some attachments are not ready, not yours, or already used elsewhere.',
        'MEDIA_NOT_ATTACHABLE',
        { mediaIds: missing },
      );
    }

    const byId = new Map(attached.map((a) => [a.id, a]));
    const publicUrl = (p) => storage.publicUrl(p);
    return unique.map((id) => mediaMapper.toApiMedia(byId.get(id), { publicUrl }));
  });
}
