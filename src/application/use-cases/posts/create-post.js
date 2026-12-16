/**
 * Publish a question or a showcase.
 *
 * Everything that must agree happens in one transaction: the row, its media, and the
 * author's counter. A post that exists with its photos detached is the failure mode
 * people notice immediately and cannot fix themselves.
 *
 * The entity is built *before* the insert so a broken post is rejected without touching
 * the database — and so the rules hold for any caller, not just this endpoint.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { makePost } from '../../../domain/entities/post.entity.js';
import { MAX_MEDIA_PER_POST } from '../../../domain/entities/media-asset.entity.js';
import { BadRequestError } from '../../errors/index.js';
import { postMapper } from '../../mappers/index.js';

export function makeCreatePost({
  postRepository,
  catalogRepository,
  userRepository,
  transaction,
  attachMedia,
  listEntityMedia,
}) {
  return withDomainErrors(async function createPost(input) {
    const { authorId, mediaIds = [] } = input;

    if (mediaIds.length > MAX_MEDIA_PER_POST) {
      throw new BadRequestError(`A post carries at most ${MAX_MEDIA_PER_POST} files.`, 'TOO_MANY_MEDIA');
    }

    // The entity decides whether this is a valid post at all.
    const post = makePost({ ...input, authorId });

    // Catalog references are checked here rather than by a foreign key alone, so the
    // caller gets "that printer does not exist" instead of a 409 about a constraint.
    if (post.printerId) {
      const printer = await catalogRepository.findPrinterById(post.printerId);
      if (!printer || !printer.is_active) throw new NotFoundError('Printer');
    }
    if (post.materialId) {
      const [material] = await catalogRepository.findMaterialsByIds([post.materialId]);
      if (!material) throw new NotFoundError('Material');
    }
    if (post.symptomId) {
      const [symptom] = await catalogRepository.findSymptomsByIds([post.symptomId]);
      if (!symptom) throw new NotFoundError('Symptom');
    }

    const created = await transaction.run(async () => {
      const row = await postRepository.create({
        authorId: post.authorId,
        communityId: post.communityId,
        type: post.type,
        title: post.title,
        body: post.body,
        printerId: post.printerId,
        symptomId: post.symptomId,
        materialId: post.materialId,
        printContext: post.printContext,
        tags: [...post.tags],
        tried: [...post.tried],
      });

      if (mediaIds.length) {
        await attachMedia({ ids: mediaIds, ownerId: authorId, entityType: 'post', entityId: row.id });
      }

      await userRepository.bumpStats(authorId, post.isQuestion() ? { questions: 1 } : { showcases: 1 });

      return row;
    });

    const row = await postRepository.findById(created.id, authorId);
    const media = mediaIds.length ? await listEntityMedia({ entityType: 'post', entityId: created.id }) : [];

    return postMapper.toApiPost(row, { viewerId: authorId, media });
  });
}
