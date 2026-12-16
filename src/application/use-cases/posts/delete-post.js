/**
 * Soft-delete a post.
 *
 * The author or a moderator. Soft, because answers and comments hang off it and hard
 * deletion would take other people's writing with it — and because a moderator needs to
 * see what was removed.
 *
 * The author's counter comes back down in the same transaction, and the media is
 * released so the sweeper reclaims the bytes.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { postMapper } from '../../mappers/index.js';

export function makeDeletePost({
  postRepository,
  userRepository,
  auditRepository,
  communityRepository,
  transaction,
  removeEntityMedia,
}) {
  return withDomainErrors(async function deletePost({ postId, user }, context = {}) {
    const row = await postRepository.findById(postId, user.id);
    if (!row) throw new NotFoundError('Post');

    const post = postMapper.toDomainPost(row);
    if (!post.canBeDeletedBy(user)) {
      throw new ForbiddenError('You cannot delete that post.', 'NOT_POST_AUTHOR');
    }

    await transaction.run(async () => {
      const deleted = await postRepository.softDelete(postId);
      if (!deleted) throw new NotFoundError('Post');
      await userRepository.bumpStats(post.authorId, post.isQuestion() ? { questions: -1 } : { showcases: -1 });
      if (row.community_id) await communityRepository.adjustCounters(row.community_id, { posts: -1 });
    });

    await removeEntityMedia({ entityType: 'post', entityId: postId });

    await auditRepository.record({
      action: AuditAction.POST_DELETED,
      actorId: user.id,
      entityType: 'post',
      entityId: postId,
      data: { byModerator: post.authorId !== user.id },
      context,
    });
  });
}
