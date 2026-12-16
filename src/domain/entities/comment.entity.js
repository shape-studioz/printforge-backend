/**
 * A comment, on a post or on an answer.
 *
 * `answerId` and `parentCommentId` are both optional and both narrow where the comment
 * hangs. A comment always carries its `postId` even when it is a reply three steps
 * down, because every read of a thread starts from the post — storing only the parent
 * would mean a recursive query to render one screen.
 */
import { DomainError, DomainValidationError } from '../errors.js';
import { UserRole } from '../constants/user.js';

const MIN_BODY = 1;
const MAX_BODY = 4_000;

export function makeComment({
  id = null,
  postId,
  answerId = null,
  parentCommentId = null,
  authorId,
  body,
  likeCount = 0,
  createdAt = null,
  updatedAt = null,
  editedAt = null,
  deletedAt = null,
} = {}) {
  const issues = [];

  if (!postId) issues.push({ field: 'postId', message: 'A comment belongs to a post.' });
  if (!authorId) issues.push({ field: 'authorId', message: 'A comment needs an author.' });

  const bodyValue = String(body ?? '').trim();
  if (bodyValue.length < MIN_BODY) issues.push({ field: 'body', message: 'Write a comment.' });
  if (bodyValue.length > MAX_BODY) issues.push({ field: 'body', message: 'That comment is too long.' });

  if (issues.length) throw new DomainValidationError(issues);

  return Object.freeze({
    id,
    postId,
    answerId,
    parentCommentId,
    authorId,
    body: bodyValue,
    likeCount,
    createdAt,
    updatedAt,
    editedAt,
    deletedAt,

    isDeleted: () => Boolean(deletedAt),
    isReply: () => Boolean(parentCommentId),
    isOnAnswer: () => Boolean(answerId),
    isAuthor: (userId) => Boolean(userId) && userId === authorId,
    canBeEditedBy: (user) => Boolean(user) && user.id === authorId,
    canBeDeletedBy: (user) =>
      Boolean(user) && (user.id === authorId || user.role === UserRole.ADMIN || user.role === UserRole.MODERATOR),
  });
}

export function assertCommentTarget({ answerId, parentComment, postId }) {
  if (parentComment) {
    if (parentComment.postId !== postId) {
      throw new DomainError('That comment is on a different post.', 'COMMENT_POST_MISMATCH');
    }
    // One level of reply. Deep threading looks free in a schema and is miserable in a
    // 400-pixel-wide column; every app that shipped it flattened it later.
    if (parentComment.isReply()) {
      throw new DomainError('You can only reply one level deep.', 'COMMENT_TOO_DEEP');
    }
    if (answerId && parentComment.answerId !== answerId) {
      throw new DomainError('That comment is not on this answer.', 'COMMENT_ANSWER_MISMATCH');
    }
  }
}
