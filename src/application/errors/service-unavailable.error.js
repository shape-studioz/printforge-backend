import { ApplicationError } from './application.error.js';

export class ServiceUnavailableError extends ApplicationError {
  constructor(message = 'A dependency is unavailable.', code = 'SERVICE_UNAVAILABLE') {
    super(message, { httpStatusCode: 503, code });
  }
}
