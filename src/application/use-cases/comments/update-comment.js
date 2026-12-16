/** Edit a comment. Author only; past the quiet window the edit is stamped. */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { SILENT_EDIT_WINDOW_MINUTES } from '../../../domain/constants/post.js';
import { makeComment } from '../../../domain/entities/comment.entity.js';
import { commentMapper } from '../../mappers/index.js';

export function makeUpdateComment({ commentRepository, clock }) {
  return withDomainErrors(async function updateComment({ commentId, user, body }) {
    const row = await commentRepository.findById(commentId, user.id);
    if (!row) throw new NotFoundError('Comment');

    const comment = commentMapper.toDomainComment(row);
    if (!comment.canBeEditedBy(user)) {
      throw new ForbiddenError('You can only edit your own comment.', 'NOT_COMMENT_AUTHOR');
    }

    const next = makeComment({ postId: comment.postId, authorId: comment.authorId, body });

    const ageMinutes = (clock.now().getTime() - new Date(row.created_at).getTime()) / 60_000;
    await commentRepository.update(commentId, {
      body: next.body,
      markEdited: ageMinutes > SILENT_EDIT_WINDOW_MINUTES,
    });

    return commentMapper.toApiComment(await commentRepository.findById(commentId, user.id), { viewerId: user.id });
  });
}
