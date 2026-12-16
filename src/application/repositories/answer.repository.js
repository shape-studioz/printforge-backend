/**
 * Answers and their votes.
 *
 * `castVote` is one method, not `upvote`/`downvote`/`removeVote`: a vote is a single
 * value that can be set to 1, -1 or withdrawn, and the counter adjustment depends on
 * what it was before. Three methods means three places that each have to get that
 * before-and-after arithmetic right.
 */
import { definePort } from './define-port.js';

export const AnswerRepositoryPort = definePort('AnswerRepository', [
  'create',
  'findById',
  'update',
  'softDelete',
  'listForPost',
  'listByAuthor',
  'countForPost',

  'castVote',
  'findVote',
  'getViewerVotes',
  'adjustVoteCount',
]);
