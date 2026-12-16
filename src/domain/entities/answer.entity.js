/**
 * An answer to a question.
 *
 * The rule worth stating out loud: **you cannot accept your own answer.** Without it,
 * the "solved" badge is self-awarded and stops meaning that a stranger helped — which
 * is the only thing it is for.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import { UserRole } from '../constants/user.js';

const MIN_BODY = 2;
const MAX_BODY = 20_000;

export function makeAnswer({
  id = null,
  postId,
  authorId,
  body,
  voteCount = 0,
  isAccepted = false,
  createdAt = null,
  updatedAt = null,
  editedAt = null,
  deletedAt = null,
} = {}) {
  const issues = [];

  if (!postId) issues.push({ field: 'postId', message: 'An answer belongs to a question.' });
  if (!authorId) issues.push({ field: 'authorId', message: 'An answer needs an author.' });

  const bodyValue = String(body ?? '').trim();
  if (bodyValue.length < MIN_BODY) issues.push({ field: 'body', message: 'Write an answer.' });
  if (bodyValue.length > MAX_BODY) issues.push({ field: 'body', message: 'That answer is too long.' });

  if (issues.length) throw new DomainValidationError(issues);

  return Object.freeze({
    id,
    postId,
    authorId,
    body: bodyValue,
    voteCount,
    isAccepted,
    createdAt,
    updatedAt,
    editedAt,
    deletedAt,

    isDeleted: () => Boolean(deletedAt),
    isAuthor: (userId) => Boolean(userId) && userId === authorId,
    canBeEditedBy: (user) => Boolean(user) && user.id === authorId,
    canBeDeletedBy: (user) =>
      Boolean(user) && (user.id === authorId || user.role === UserRole.ADMIN || user.role === UserRole.MODERATOR),
  });
}

/**
 * Who may accept this answer, and may they.
 *
 * Both halves are checked here rather than in the use case so that an admin tool or an
 * import cannot mark a thread solved by its own author.
 */
export function assertCanAccept({ answer, post, userId }) {
  if (!answer) throw new DomainError('That answer does not exist.', 'ANSWER_NOT_FOUND');
  if (answer.isDeleted()) throw new DomainError('That answer was deleted.', 'ANSWER_DELETED');
  if (!post) throw new DomainError('That post does not exist.', 'POST_NOT_FOUND');
  if (answer.postId !== post.id) {
    throw new DomainError('That answer is not on this question.', 'ANSWER_POST_MISMATCH');
  }
  if (!post.isQuestion()) throw new DomainError('Only a question can have an accepted answer.', 'POST_NOT_QUESTION');
  if (!post.canAcceptAnswers(userId)) {
    throw new DomainError('Only the person who asked can accept an answer.', 'NOT_POST_AUTHOR');
  }
  if (answer.authorId === userId) {
    throw new DomainError('You cannot accept your own answer.', 'CANNOT_ACCEPT_OWN_ANSWER');
  }
}
