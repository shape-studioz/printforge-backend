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
