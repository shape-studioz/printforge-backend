/**
 * Up-vote, down-vote or withdraw.
 *
 * The counter moves by `new - previous`, which is the only arithmetic that survives
 * someone switching an up-vote to a down-vote — that is a change of two, and a naive
 * `+1 / -1` gets it wrong every time.
 *
 * You cannot vote on your own answer. Not a moral position: a score people can inflate
 * on themselves stops ordering anything.
 */
import { NotFoundError, ForbiddenError, BadRequestError } from '../../errors/index.js';
import { withDomainErrors } from '../../errors/translate-domain-error.js';
import { VOTE_VALUES } from '../../../domain/constants/post.js';

export function makeVoteOnAnswer({ answerRepository, postRepository, transaction }) {
  return withDomainErrors(async function voteOnAnswer({ answerId, userId, value }) {
    if (!VOTE_VALUES.includes(value)) {
      throw new BadRequestError('A vote is 1, -1 or 0 to withdraw.', 'VOTE_VALUE_INVALID');
    }

    const row = await answerRepository.findById(answerId, userId);
    if (!row || !(await postRepository.findById(row.post_id, userId))) throw new NotFoundError('Answer');
    if (row.author_id === userId) {
      throw new ForbiddenError('You cannot vote on your own answer.', 'CANNOT_VOTE_OWN_ANSWER');
    }

    const result = await transaction.run(async () => {
      const { previousValue, newValue } = await answerRepository.castVote({ answerId, userId, value });
      const delta = newValue - previousValue;
      if (delta === 0) return null;
      return answerRepository.adjustVoteCount(answerId, delta);
    });

    return {
      answerId,
      vote: value,
      votes: result?.vote_count ?? row.vote_count,
    };
  });
}
