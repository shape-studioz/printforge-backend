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
import { NotificationType } from '../../../domain/constants/notification.js';

export function makeSetPostLike({ postRepository, userRepository, transaction, notify }) {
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

    // Only on the way up, and only when the row actually moved: un-liking is not news,
    // and a double tap must not buzz twice. Likes are a grouped type, so a burst folds
    // into one line.
    if (liked && counts) {
      const actor = await userRepository.findById(userId);
      await notify({
        userId: row.author_id,
        actorId: userId,
        actorName: actor?.display_name,
        type: NotificationType.POST_LIKED,
        entityType: 'post',
        entityId: postId,
        subject: row.title,
        data: { postId },
      });
    }

    return {
      postId,
      liked,
      likes: Number(counts?.like_count ?? row.like_count ?? 0),
    };
  });
}
