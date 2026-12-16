import { ApplicationError } from './application.error.js';

export class UnauthorizedError extends ApplicationError {
  constructor(message = 'Authentication required.', code = 'UNAUTHENTICATED') {
    super(message, { httpStatusCode: 401, code });
  }
}
