/**
 * Count a view, at most once per person per day.
 *
 * Deliberately forgiving: an unknown post is not an error, because this is called as
 * the screen opens and a 404 toast over someone's reading is worse than a lost count.
 * Anonymous views are not counted at all — there is no honest way to dedupe them
 * without fingerprinting the reader, and an inflated number is worse than a missing one.
 */
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeRecordPostView({ postRepository, transaction }) {
  return withDomainErrors(async function recordPostView({ postId, userId }) {
    if (!userId) return { counted: false };

    const counted = await transaction.run(async () => {
      const isFirstToday = await postRepository.recordView({ postId, userId });
      if (!isFirstToday) return false;
      await postRepository.adjustCounters(postId, { views: 1 });
      return true;
    });

    return { counted };
  });
}
