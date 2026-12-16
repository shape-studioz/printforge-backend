/**
 * Like and unlike, as one use case taking a boolean.
 *
 * Two use cases would be two copies of "move the counter by one in the same transaction
 * as the row", and the second copy is the one that forgets. The repository reports
 * whether the row actually changed, so a double tap is idempotent and the count stays
 * honest.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeSetPostLike({ postRepository, transaction }) {
  return withDomainErrors(async function setPostLike({ postId, userId, liked }) {
    const row = await postRepository.findById(postId, userId);
    if (!row) throw new NotFoundError('Post');

    const counts = await transaction.run(async () => {
      const changed = liked
        ? await postRepository.like({ postId, userId })
        : await postRepository.unlike({ postId, userId });

      if (!changed) return null;
      return postRepository.adjustCounters(postId, { likes: liked ? 1 : -1 });
    });

    return {
      postId,
      liked,
      likes: Number(counts?.like_count ?? row.like_count ?? 0),
    };
  });
}
