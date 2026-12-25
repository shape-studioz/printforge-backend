/**
 * The composer's live hint: "this may already be solved".
 *
 * Ranked by symptom, then printer, then material, then text similarity. Answering
 * someone before they post is the cheapest help the product can give — it costs nobody
 * any time, and it keeps the hundredth copy of the same warping question off the feed.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { postMapper } from '../../mappers/index.js';

export function makeFindSimilarSolved({ postRepository }) {
  return withDomainErrors(async function findSimilarSolved({
    symptomId = null,
    printerId = null,
    materialId = null,
    title = null,
    limit = 3,
    viewerId = null,
  }) {
    const rows = await postRepository.findSimilarSolved({
      symptomId,
      printerId,
      materialId,
      text: title,
      limit,
      viewerId,
    });
    return rows.map(postMapper.toApiSimilarSolved);
  });
}
