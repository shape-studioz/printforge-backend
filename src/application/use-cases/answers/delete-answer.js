/**
 * Soft-delete an answer.
 *
 * If it was the accepted one, the question reverts to open and the answerer loses the
 * `accepted` credit — otherwise a thread stays badged "solved" by something nobody can
 * read, and a reputation counter keeps pointing at a deleted row.
 */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { answerMapper } from '../../mappers/index.js';

export function makeDeleteAnswer({
  answerRepository,
  postRepository,
  userRepository,
  auditRepository,
  transaction,
  removeEntityMedia,
}) {
  return withDomainErrors(async function deleteAnswer({ answerId, user }, context = {}) {
    const row = await answerRepository.findById(answerId, user.id);
    if (!row) throw new NotFoundError('Answer');

    const answer = answerMapper.toDomainAnswer(row);
    if (!answer.canBeDeletedBy(user)) {
      throw new ForbiddenError('You cannot delete that answer.', 'NOT_ANSWER_AUTHOR');
    }

    await transaction.run(async () => {
      const deleted = await answerRepository.softDelete(answerId);
      if (!deleted) throw new NotFoundError('Answer');

      if (row.is_accepted) {
        await postRepository.clearAcceptedAnswer(row.post_id);
        await userRepository.bumpStats(row.author_id, { accepted: -1 });
      }

      await postRepository.adjustCounters(row.post_id, { answers: -1 });
      await userRepository.bumpStats(row.author_id, { answers: -1 });
    });

    await removeEntityMedia({ entityType: 'answer', entityId: answerId });

    await auditRepository.record({
      action: AuditAction.ANSWER_DELETED,
      actorId: user.id,
      entityType: 'answer',
      entityId: answerId,
      data: { byModerator: row.author_id !== user.id, wasAccepted: Boolean(row.is_accepted) },
      context,
    });
  });
}
