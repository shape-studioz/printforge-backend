import { ApplicationError } from './application.error.js';

export class ConflictError extends ApplicationError {
  constructor(message = 'That conflicts with something that already exists.', code = 'CONFLICT', details = null) {
    super(message, { httpStatusCode: 409, code, details });
  }
}
