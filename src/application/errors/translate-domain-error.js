/**
 * The one place a `DomainError` becomes an `ApplicationError`.
 *
 * Use cases call this in their catch, so the domain never grows an opinion about HTTP
 * and the HTTP layer never grows an opinion about business rules. Adding a domain error
 * code means adding one line here, not touching a controller.
 */
import { DomainError, DomainValidationError } from '../../domain/errors.js';
import { ApplicationError } from './application.error.js';
import { ValidationError } from './validation.error.js';
import { ConflictError } from './conflict.error.js';
import { ForbiddenError } from './forbidden.error.js';
import { NotFoundError } from './not-found.error.js';
import { BadRequestError } from './bad-request.error.js';

/** Domain codes that are not "you sent something invalid" but something more specific. */
const BY_CODE = {
  ACCOUNT_SUSPENDED: (err) => new ForbiddenError(err.message, 'ACCOUNT_SUSPENDED'),
  ACCOUNT_DELETED: (err) => new ForbiddenError(err.message, 'ACCOUNT_DELETED'),
  USER_NOT_FOUND: () => new NotFoundError('Account'),
  MEDIA_NOT_FOUND: () => new NotFoundError('Media'),
  MEDIA_NOT_OWNED: (err) => new ForbiddenError(err.message, 'MEDIA_NOT_OWNED'),
  MEDIA_NOT_COMMITTED: (err) => new BadRequestError(err.message, 'MEDIA_NOT_COMMITTED'),
  MEDIA_ALREADY_ATTACHED: (err) => new ConflictError(err.message, 'MEDIA_ALREADY_ATTACHED'),

  // Content. A deleted post reads as "not there" rather than "was here and is gone":
  // the client has nothing to show either way, and 404 keeps a deleted thread from
  // being probed for.
  POST_NOT_FOUND: () => new NotFoundError('Post'),
  POST_DELETED: () => new NotFoundError('Post'),
  ANSWER_NOT_FOUND: () => new NotFoundError('Answer'),
  ANSWER_DELETED: () => new NotFoundError('Answer'),

  // Who you are, not what you sent — 403, so the app shows "you can't do that" rather
  // than highlighting a field.
  NOT_POST_AUTHOR: (err) => new ForbiddenError(err.message, 'NOT_POST_AUTHOR'),
  CANNOT_ACCEPT_OWN_ANSWER: (err) => new ForbiddenError(err.message, 'CANNOT_ACCEPT_OWN_ANSWER'),

  // The request is coherent but aimed at the wrong thing.
  POST_NOT_QUESTION: (err) => new BadRequestError(err.message, 'POST_NOT_QUESTION'),
  ANSWER_POST_MISMATCH: (err) => new BadRequestError(err.message, 'ANSWER_POST_MISMATCH'),
  COMMENT_POST_MISMATCH: (err) => new BadRequestError(err.message, 'COMMENT_POST_MISMATCH'),
  COMMENT_ANSWER_MISMATCH: (err) => new BadRequestError(err.message, 'COMMENT_ANSWER_MISMATCH'),
  COMMENT_TOO_DEEP: (err) => new BadRequestError(err.message, 'COMMENT_TOO_DEEP'),

  // Communities. A room is findable even when private, so its absence is a real 404
  // and its privacy is a real 403 — the client shows "join to see the posts" rather
  // than an empty feed.
  COMMUNITY_NOT_FOUND: () => new NotFoundError('Community'),
  COMMUNITY_PRIVATE: (err) => new ForbiddenError(err.message, 'COMMUNITY_PRIVATE'),
  NOT_COMMUNITY_STAFF: (err) => new ForbiddenError(err.message, 'NOT_COMMUNITY_STAFF'),
  LAST_OWNER_CANNOT_LEAVE: (err) => new BadRequestError(err.message, 'LAST_OWNER_CANNOT_LEAVE'),

  // Print requests. `REQUEST_TRANSITION_INVALID` stays a 422: it is the one that says
  // "what you sent cannot be true of this job", and the client shows the message.
  REQUEST_NOT_FOUND: () => new NotFoundError('Print request'),
  OFFER_NOT_FOUND: () => new NotFoundError('Offer'),
  NOT_REQUEST_PARTY: (err) => new ForbiddenError(err.message, 'NOT_REQUEST_PARTY'),
  NOT_REQUEST_OWNER: (err) => new ForbiddenError(err.message, 'NOT_REQUEST_OWNER'),
  NOT_OFFER_MAKER: (err) => new ForbiddenError(err.message, 'NOT_OFFER_MAKER'),
  CANNOT_OFFER_OWN_REQUEST: (err) => new ForbiddenError(err.message, 'CANNOT_OFFER_OWN_REQUEST'),
  REQUEST_CLOSED: (err) => new BadRequestError(err.message, 'REQUEST_CLOSED'),
  OFFER_NOT_PENDING: (err) => new BadRequestError(err.message, 'OFFER_NOT_PENDING'),
  OFFER_ALREADY_ACCEPTED: (err) => new BadRequestError(err.message, 'OFFER_ALREADY_ACCEPTED'),

  // Messaging. A non-participant gets 404 rather than 403: confirming that a
  // conversation exists is itself information about who is talking to whom.
  CONVERSATION_NOT_FOUND: () => new NotFoundError('Conversation'),
  CONVERSATION_LEFT: (err) => new ForbiddenError(err.message, 'CONVERSATION_LEFT'),
  MESSAGE_NOT_FOUND: () => new NotFoundError('Message'),
  NOT_MESSAGE_SENDER: (err) => new ForbiddenError(err.message, 'NOT_MESSAGE_SENDER'),
  MESSAGE_NOT_DELETABLE: (err) => new BadRequestError(err.message, 'MESSAGE_NOT_DELETABLE'),
  USER_BLOCKED: (err) => new ForbiddenError(err.message, 'USER_BLOCKED'),

  // Tools. Asking a spool for more than it has is a bad request, not a malformed one:
  // the body was fine, the shelf simply says no — and the message carries the number.
  SPOOL_NOT_FOUND: () => new NotFoundError('Spool'),
  SPOOL_INSUFFICIENT: (err) => new BadRequestError(err.message, 'SPOOL_INSUFFICIENT'),
  SPOOL_OVERFILL: (err) => new BadRequestError(err.message, 'SPOOL_OVERFILL'),
  USAGE_AMOUNT_INVALID: (err) => new BadRequestError(err.message, 'USAGE_AMOUNT_INVALID'),

  // Trust and safety.
  REPORT_SELF: (err) => new ForbiddenError(err.message, 'REPORT_SELF'),
  REPORT_NOT_FOUND: () => new NotFoundError('Report'),
  REPORT_CLOSED: (err) => new BadRequestError(err.message, 'REPORT_CLOSED'),
  TARGET_NOT_REMOVABLE: (err) => new BadRequestError(err.message, 'TARGET_NOT_REMOVABLE'),
  BLOCK_SELF: (err) => new BadRequestError(err.message, 'BLOCK_SELF'),
  BLOCK_TARGET_MISSING: (err) => new BadRequestError(err.message, 'BLOCK_TARGET_MISSING'),
};

export function translateDomainError(err) {
  if (err instanceof ApplicationError) return err;

  if (err instanceof DomainValidationError) {
    return new ValidationError(err.issues, err.message);
  }

  if (err instanceof DomainError) {
    const build = BY_CODE[err.code];
    if (build) return build(err);
    // A broken invariant with no special mapping is the caller sending something our
    // world does not allow — 422, with the domain's own code kept so the app can branch.
    return new ValidationError([{ field: '(domain)', message: err.message }], err.message);
  }

  return err;
}

/** Wraps a use case so every domain error leaves it already translated. */
export function withDomainErrors(fn) {
  return async function translated(...args) {
    try {
      return await fn(...args);
    } catch (err) {
      throw translateDomainError(err);
    }
  };
}
