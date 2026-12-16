/**
 * The error taxonomy for the application layer.
 *
 * `httpStatusCode` lives here rather than in the domain because the domain has no idea
 * what HTTP is — a `DomainError` says "this rule was broken" and the application decides
 * whether that is a 422, a 409 or a 403. The HTTP adapter then only has to read the
 * number; it never classifies anything itself.
 *
 * `expose` separates "the caller did something wrong" (safe to echo back) from "we
 * broke" (log the detail, return a generic message). A Postgres constraint name is not
 * something an untrusted client gets to see.
 */
export class ApplicationError extends Error {
  constructor(message, {
    httpStatusCode = 500,
    code = 'INTERNAL_ERROR',
    details = null,
    cause = null,
    expose = httpStatusCode < 500,
  } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = new.target.name;
    this.httpStatusCode = httpStatusCode;
    this.code = code;
    this.details = details;
    this.expose = expose;
    Error.captureStackTrace?.(this, new.target);
  }

  toJSON() {
    return { code: this.code, message: this.message, details: this.details };
  }
}

export function isApplicationError(err) {
  return err instanceof ApplicationError;
}
