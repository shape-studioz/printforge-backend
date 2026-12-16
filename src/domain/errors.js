/**
 * The only error the domain throws.
 *
 * It carries no HTTP status, because the domain does not know what HTTP is. The
 * application layer catches it and decides whether a broken invariant is a 422, a 409 or
 * something else — which is the whole reason this layer can be reused by a cron or a
 * queue consumer that has no request to respond to.
 */
export class DomainError extends Error {
  constructor(message, code = 'DOMAIN_RULE_VIOLATED', details = null) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, DomainError);
  }
}

/** Several broken rules at once, so a form can show every problem in one pass. */
export class DomainValidationError extends DomainError {
  constructor(issues, message = 'Some values are not valid.') {
    super(message, 'DOMAIN_VALIDATION_FAILED', issues);
    this.name = 'DomainValidationError';
    this.issues = issues;
  }
}
