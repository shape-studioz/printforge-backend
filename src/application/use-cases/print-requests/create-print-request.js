/**
 * Post a job to the board.
 *
 * The entity does the arithmetic on money and the sanity checks on the budget and the
 * position, so a malformed request never reaches the database and the same rules apply
 * to any caller.
 */
import { NotFoundError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makePrintRequest } from '../../../domain/entities/print-request.entity.js';
import { MAX_MEDIA_PER_POST } from '../../../domain/entities/media-asset.entity.js';
import { printRequestMapper } from '../../mappers/index.js';

export function makeCreatePrintRequest({
  printRequestRepository,
  catalogRepository,
  attachMedia,
  listEntityMedia,
}) {
  return withDomainErrors(async function createPrintRequest(input) {
    const { requesterId, mediaIds = [] } = input;

    if (mediaIds.length > MAX_MEDIA_PER_POST) {
      throw new BadRequestError(`A request carries at most ${MAX_MEDIA_PER_POST} files.`, 'TOO_MANY_MEDIA');
    }

    const request = makePrintRequest(input);

    if (request.materialId) {
      const [material] = await catalogRepository.findMaterialsByIds([request.materialId]);
      if (!material) throw new NotFoundError('Material');
    }

    const created = await printRequestRepository.create(request);

    if (mediaIds.length) {
      await attachMedia({
        ids: mediaIds,
        ownerId: requesterId,
        entityType: 'print_request',
        entityId: created.id,
      });
    }

    const row = await printRequestRepository.findById(created.id);
    const media = mediaIds.length
      ? await listEntityMedia({ entityType: 'print_request', entityId: created.id })
      : [];

    return { ...printRequestMapper.toApiRequest(row, { viewerId: requesterId }), media };
  });
}
