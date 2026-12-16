import { ApplicationError } from './application.error.js';

export class RateLimitError extends ApplicationError {
  constructor(message = 'Too many requests. Try again shortly.', retryAfterSeconds = 60) {
    super(message, { httpStatusCode: 429, code: 'RATE_LIMITED', details: { retryAfterSeconds } });
  }
}
