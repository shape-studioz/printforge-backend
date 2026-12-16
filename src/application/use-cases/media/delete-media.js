/**
 * Delete an asset.
 *
 * Database first, bucket second: a row marked deleted whose object survives is a small
 * bill, while an object deleted out from under a live row is a broken image in
 * someone's post.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';

export function makeDeleteMedia({ mediaRepository, auditRepository, storage }) {
  return withDomainErrors(async function deleteMedia({ ownerId, mediaId }, context = {}) {
    const asset = await mediaRepository.findById(mediaId);
    if (!asset) throw new NotFoundError('Media');
    if (asset.owner_id !== ownerId) throw new ForbiddenError('That upload belongs to someone else.');

    await mediaRepository.markDeleted(asset.id);
    await storage.deleteObject(asset.object_path);

    await auditRepository.record({
      action: AuditAction.MEDIA_DELETED,
      actorId: ownerId,
      entityType: 'media',
      entityId: asset.id,
      context,
    });
  });
}
