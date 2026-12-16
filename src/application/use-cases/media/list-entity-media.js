/** Everything attached to one post, request or message. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { mediaMapper } from '../../mappers/index.js';

export function makeListEntityMedia({ mediaRepository, storage }) {
  return withDomainErrors(async function listEntityMedia({ entityType, entityId }) {
    const rows = await mediaRepository.findForEntity(entityType, entityId);
    const publicUrl = (p) => storage.publicUrl(p);
    return rows.map((row) => mediaMapper.toApiMedia(row, { publicUrl }));
  });
}
