/**
 * Step 3: confirm the bytes actually arrived, and are what was promised.
 *
 * Not a formality. Without it, a client that is told "you may upload 2 MB of JPEG" can
 * simply not upload, or upload something else, and a post ends up referencing an object
 * that is not there. The commit re-reads the object's real size and content type from
 * the bucket and refuses anything that does not match what was signed for — deleting
 * the object as it goes, so a rejected upload does not sit in the bucket being billed.
 */
import { NotFoundError, ForbiddenError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { isVideoType } from '../../../domain/constants/media.js';
import { MediaStatus } from '../../../domain/constants/media.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { mediaMapper } from '../../mappers/index.js';

export function makeCommitUpload({ mediaRepository, auditRepository, storage, limits }) {
  const toApi = (row) => mediaMapper.toApiMedia(row, { publicUrl: (p) => storage.publicUrl(p) });

  return withDomainErrors(async function commitUpload({ ownerId, mediaId, width, height, durationMs }, context = {}) {
    const asset = await mediaRepository.findById(mediaId);
    if (!asset) throw new NotFoundError('Upload');
    if (asset.owner_id !== ownerId) throw new ForbiddenError('That upload belongs to someone else.');
    // Committing twice is the client retrying, not an error.
    if (asset.status === MediaStatus.COMMITTED) return toApi(asset);

    const object = await storage.statObject(asset.object_path);
    if (!object) {
      throw new BadRequestError('The file did not arrive. Upload it and try again.', 'UPLOAD_NOT_FOUND');
    }

    // The signed URL constrains the length range at the bucket's edge, but the declared
    // content type is worth re-checking: it is what every client will trust later.
    if (object.contentType && object.contentType !== asset.content_type) {
      await storage.deleteObject(asset.object_path);
      await mediaRepository.markDeleted(asset.id);
      throw new BadRequestError('The uploaded file is not the type you asked to upload.', 'UPLOAD_TYPE_MISMATCH');
    }

    const maxBytes = isVideoType(asset.content_type) ? limits.maxVideoBytes : limits.maxImageBytes;
    if (object.sizeBytes > maxBytes) {
      await storage.deleteObject(asset.object_path);
      await mediaRepository.markDeleted(asset.id);
      throw new BadRequestError('That file is larger than the limit.', 'UPLOAD_TOO_LARGE');
    }

    const committed = await mediaRepository.markCommitted({
      id: asset.id,
      actualBytes: object.sizeBytes,
      checksum: object.checksum,
      width,
      height,
      durationMs,
    });

    await auditRepository.record({
      action: AuditAction.MEDIA_UPLOAD_COMMITTED,
      actorId: ownerId,
      entityType: 'media',
      entityId: asset.id,
      data: { sizeBytes: object.sizeBytes },
      context,
    });

    return toApi(committed ?? (await mediaRepository.findById(asset.id)));
  });
}
