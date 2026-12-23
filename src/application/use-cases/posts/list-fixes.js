/**
 * Explore's "Fixes" tab and the Home suggestion strip: solved questions with the answer
 * that solved them.
 *
 * This is the product's best screen and the cheapest: somebody already did the work of
 * asking, answering and confirming, and all this does is show it to the next person with
 * the same symptom.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { postMapper } from '../../mappers/index.js';

export function makeListFixes({ postRepository, publicUrl }) {
  return withDomainErrors(async function listFixes({ group, printerId, symptomId, limit = 20, viewerId = null }) {
    const rows = await postRepository.listFixes({ group, printerId, symptomId, limit, viewerId });
    return rows.map((row) => postMapper.toApiFix(row, { viewerId, publicUrl }));
  });
}
