/** Edit an answer. Author only; past the quiet window the edit is stamped. */
import { NotFoundError, ForbiddenError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { SILENT_EDIT_WINDOW_MINUTES } from '../../../domain/constants/post.js';
import { makeAnswer } from '../../../domain/entities/answer.entity.js';
import { answerMapper } from '../../mappers/index.js';

export function makeUpdateAnswer({ answerRepository, clock }) {
  return withDomainErrors(async function updateAnswer({ answerId, user, body }) {
    const row = await answerRepository.findById(answerId, user.id);
    if (!row) throw new NotFoundError('Answer');

    const answer = answerMapper.toDomainAnswer(row);
    if (!answer.canBeEditedBy(user)) {
      throw new ForbiddenError('You can only edit your own answer.', 'NOT_ANSWER_AUTHOR');
    }

    // Validate the proposed body through the entity before writing it.
    const next = makeAnswer({ postId: answer.postId, authorId: answer.authorId, body });

    const ageMinutes = (clock.now().getTime() - new Date(row.created_at).getTime()) / 60_000;
    await answerRepository.update(answerId, {
      body: next.body,
      markEdited: ageMinutes > SILENT_EDIT_WINDOW_MINUTES,
    });

    return answerMapper.toApiAnswer(await answerRepository.findById(answerId, user.id), { viewerId: user.id });
  });
}
