/**
 * Mark an answer as the one that solved it — and un-mark it.
 *
 * The rules live in the domain (`assertCanAccept`): only the person who asked, only on
 * a question, never your own answer. All three are what make the "solved" badge mean
 * that a stranger helped, which is the only thing it is for.
 *
 * A thread is badged, never closed. Someone can still add a better answer next year,
 * and the asker can move the badge.
 */
import { NotFoundError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { assertCanAccept } from '../../../domain/entities/answer.entity.js';
import { AuditAction } from '../../common/audit/audit-action.js';
import { postMapper, answerMapper } from '../../mappers/index.js';
import { NotificationType } from '../../../domain/constants/notification.js';

export function makeAcceptAnswer({
  answerRepository,
  postRepository,
  userRepository,
  auditRepository,
  transaction,
  notify,
}) {
  return withDomainErrors(async function acceptAnswer({ answerId, userId, accepted = true }, context = {}) {
    const answerRow = await answerRepository.findById(answerId, userId);
    if (!answerRow) throw new NotFoundError('Answer');

    const postRow = await postRepository.findById(answerRow.post_id, userId);
    if (!postRow) throw new NotFoundError('Post');

    const answer = answerMapper.toDomainAnswer(answerRow);
    const post = postMapper.toDomainPost(postRow);

    assertCanAccept({ answer, post, userId });

    const result = await transaction.run(async () => {
      if (accepted) {
        // Moving the badge: the previous answerer loses the credit before the new one
        // gains it, so the counters cannot both be up at once.
        if (postRow.accepted_answer_id && postRow.accepted_answer_id !== answerId) {
          const previous = await answerRepository.findById(postRow.accepted_answer_id, userId);
          if (previous) await userRepository.bumpStats(previous.author_id, { accepted: -1 });
        }
        if (postRow.accepted_answer_id !== answerId) {
          await userRepository.bumpStats(answerRow.author_id, { accepted: 1 });
        }
        return postRepository.setAcceptedAnswer({ postId: post.id, answerId });
      }

      if (postRow.accepted_answer_id === answerId) {
        await userRepository.bumpStats(answerRow.author_id, { accepted: -1 });
      }
      return postRepository.clearAcceptedAnswer(post.id);
    });

    await auditRepository.record({
      action: accepted ? AuditAction.ANSWER_ACCEPTED : AuditAction.ANSWER_UNACCEPTED,
      actorId: userId,
      entityType: 'answer',
      entityId: answerId,
      data: { postId: post.id },
      context,
    });

    if (accepted) {
      await notify({
        userId: answerRow.author_id,
        actorId: userId,
        actorName: postRow.author_display_name,
        type: NotificationType.ANSWER_ACCEPTED,
        entityType: 'post',
        entityId: post.id,
        subject: post.title,
        data: { postId: post.id, answerId },
      });
    }

    return {
      postId: post.id,
      acceptedAnswerId: result?.accepted_answer_id ?? null,
      status: result?.status ?? 'open',
    };
  });
}
