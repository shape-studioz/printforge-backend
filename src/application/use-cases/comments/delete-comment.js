/**
 * Soft-delete a comment.
 *
 * Replies are left where they are. Cascading would silently erase other people's words
 * because the person above them changed their mind; the client renders an orphaned
 * reply under a "comment removed" placeholder, which is honest and keeps the thread
 * readable.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { commentMapper } from '../../mappers/index.js';

export function makeDeleteComment({ commentRepository, postRepository, auditRepository, transaction }) {
  return withDomainErrors(async function deleteComment({ commentId, user }, context = {}) {
    const row = await commentRepository.findById(commentId, user.id);
    if (!row) throw new NotFoundError('Comment');

    const comment = commentMapper.toDomainComment(row);
    if (!comment.canBeDeletedBy(user)) {
      throw new ForbiddenError('You cannot delete that comment.', 'NOT_COMMENT_AUTHOR');
    }

    await transaction.run(async () => {
      const deleted = await commentRepository.softDelete(commentId);
      if (!deleted) throw new NotFoundError('Comment');
      await postRepository.adjustCounters(row.post_id, { comments: -1 });
    });

    await auditRepository.record({
      action: AuditAction.COMMENT_DELETED,
      actorId: user.id,
      entityType: 'comment',
      entityId: commentId,
      data: { postId: row.post_id, byModerator: row.author_id !== user.id },
      context,
    });
  });
}
