import { ApplicationError } from './application.error.js';

/** Several bad fields at once, so a form shows every problem in one pass. */
export class ValidationError extends ApplicationError {
  constructor(details, message = 'The request body or query is invalid.') {
    super(message, { httpStatusCode: 422, code: 'VALIDATION_FAILED', details });
  }
}
