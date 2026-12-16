import { ApplicationError } from './application.error.js';

export class NotFoundError extends ApplicationError {
  constructor(resource = 'Resource', code = 'NOT_FOUND') {
    super(`${resource} was not found.`, { httpStatusCode: 404, code });
  }
}
