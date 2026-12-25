/** The answers group's composition root. */
import { makeCreateAnswer } from './create-answer.js';
import { makeListAnswers } from './list-answers.js';
import { makeUpdateAnswer } from './update-answer.js';
import { makeDeleteAnswer } from './delete-answer.js';
import { makeVoteOnAnswer } from './vote-on-answer.js';
import { makeAcceptAnswer } from './accept-answer.js';

export function makeAnswerUseCases({
  answerRepository,
  postRepository,
  userRepository,
  auditRepository,
  transaction,
  clock,
  media,
  notify,
}) {
  return {
    createAnswer: makeCreateAnswer({
      answerRepository,
      postRepository,
      userRepository,
      transaction,
      attachMedia: media.attachMedia,
      listEntityMedia: media.listEntityMedia,
      notify,
    }),
    listAnswers: makeListAnswers({ answerRepository, postRepository }),
    updateAnswer: makeUpdateAnswer({ answerRepository, clock }),
    deleteAnswer: makeDeleteAnswer({
      answerRepository,
      postRepository,
      userRepository,
      auditRepository,
      transaction,
      removeEntityMedia: media.removeEntityMedia,
    }),
    voteOnAnswer: makeVoteOnAnswer({ answerRepository, postRepository, transaction }),
    acceptAnswer: makeAcceptAnswer({
      answerRepository,
      postRepository,
      userRepository,
      auditRepository,
      transaction,
      notify,
    }),
  };
}
