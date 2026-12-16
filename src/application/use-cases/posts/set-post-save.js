/** Save and unsave. Private — nobody is told you bookmarked their post. */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';

export function makeSetPostSave({ postRepository, transaction }) {
  return withDomainErrors(async function setPostSave({ postId, userId, saved }) {
    const row = await postRepository.findById(postId, userId);
    if (!row) throw new NotFoundError('Post');

    const counts = await transaction.run(async () => {
      const changed = saved
        ? await postRepository.save({ postId, userId })
        : await postRepository.unsave({ postId, userId });

      if (!changed) return null;
      return postRepository.adjustCounters(postId, { saves: saved ? 1 : -1 });
    });

    return { postId, saved, saves: Number(counts?.save_count ?? row.save_count ?? 0) };
  });
}
