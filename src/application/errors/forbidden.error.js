import { ApplicationError } from './application.error.js';

export class ForbiddenError extends ApplicationError {
  constructor(message = 'You do not have access to this.', code = 'FORBIDDEN') {
    super(message, { httpStatusCode: 403, code });
  }
}
