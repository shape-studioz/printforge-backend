import { ApplicationError } from './application.error.js';

export class BadRequestError extends ApplicationError {
  constructor(message = 'Bad request.', code = 'BAD_REQUEST', details = null) {
    super(message, { httpStatusCode: 400, code, details });
  }
}
