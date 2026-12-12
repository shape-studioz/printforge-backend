/**
 * The error taxonomy.
 *
 * Anything thrown below the controller layer is an `AppError`. The error middleware is
 * then the only place that knows about status codes, and a client always gets the same
 * envelope with a stable machine-readable `code` it can branch on.
 *
 * `expose` separates "the caller did something wrong" (safe to echo back) from
 * "we broke" (log the detail, return a generic message).
 */
export class AppError extends Error {
  constructor(message, { status = 500, code = 'INTERNAL_ERROR', details = null, cause = null, expose = status < 500 } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
    this.details = details;
    this.expose = expose;
    Error.captureStackTrace?.(this, new.target);
  }

  toJSON() {
    return { code: this.code, message: this.message, details: this.details };
  }
}

export class ValidationError extends AppError {
  constructor(details, message = 'The request body or query is invalid.') {
    super(message, { status: 422, code: 'VALIDATION_FAILED', details });
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request.', code = 'BAD_REQUEST', details = null) {
    super(message, { status: 400, code, details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required.', code = 'UNAUTHENTICATED') {
    super(message, { status: 401, code });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have access to this.', code = 'FORBIDDEN') {
    super(message, { status: 403, code });
  }
}

export class NotFoundError extends AppError {
  constructor(resource = 'Resource', code = 'NOT_FOUND') {
    super(`${resource} was not found.`, { status: 404, code });
  }
}

export class ConflictError extends AppError {
  constructor(message = 'That conflicts with something that already exists.', code = 'CONFLICT', details = null) {
    super(message, { status: 409, code, details });
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests. Try again shortly.', retryAfterSeconds = 60) {
    super(message, { status: 429, code: 'RATE_LIMITED', details: { retryAfterSeconds } });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'A dependency is unavailable.', code = 'SERVICE_UNAVAILABLE') {
    super(message, { status: 503, code });
  }
}

export function isAppError(err) {
  return err instanceof AppError;
}
