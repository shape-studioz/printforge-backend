/** Called when the thing the media belonged to is deleted. */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeRemoveEntityMedia({ mediaRepository, storage }) {
  return withDomainErrors(async function removeEntityMedia({ entityType, entityId }) {
    const rows = await mediaRepository.markDeletedForEntity(entityType, entityId);
    for (const row of rows) {
      await storage.deleteObject(row.object_path).catch(() => {});
    }
    return rows.length;
  });
}
