/**
 * The single place that turns a thrown thing into an HTTP response.
 *
 * Everything below the controller throws an `ApplicationError`, which already carries
 * the status, the machine-readable code and whether it is safe to echo. The three
 * things that are *not* one — a `ZodError`, express's body-parser failures, and a
 * genuine bug — are converted here and nowhere else.
 */
import { ZodError } from 'zod';
import { ApplicationError, ValidationError } from '../../../application/errors/index.js';
import { formatError } from '../../../adapters/inputs/http/format-response.js';
import { createLogger } from '../../logger/index.js';

const log = createLogger('http');

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `No route matches ${req.method} ${req.path}.`,
      details: null,
      requestId: req.id ?? null,
    },
  });
}

export function makeErrorHandler({ isProduction }) {
  // The fourth parameter is how express identifies error middleware; it must stay.
  return function errorHandler(err, req, res, next) {
    let appError = err;

    if (err instanceof ZodError) {
      appError = new ValidationError(formatZodIssues(err));
    } else if (!(err instanceof ApplicationError)) {
      if (err?.type === 'entity.parse.failed') {
        appError = new ApplicationError('The request body is not valid JSON.', {
          httpStatusCode: 400,
          code: 'INVALID_JSON',
        });
      } else if (err?.type === 'entity.too.large') {
        appError = new ApplicationError('The request body is too large.', {
          httpStatusCode: 413,
          code: 'PAYLOAD_TOO_LARGE',
        });
      } else {
        appError = new ApplicationError(err?.message ?? 'Unexpected error', {
          httpStatusCode: err?.status ?? err?.statusCode ?? 500,
          code: 'INTERNAL_ERROR',
          cause: err,
          expose: false,
        });
      }
    }

    const serverError = appError.httpStatusCode >= 500;

    if (serverError) {
      log.error(
        { err: { message: err?.message, stack: err?.stack, code: appError.code }, status: appError.httpStatusCode },
        'request failed',
      );
    } else {
      log.warn(
        { code: appError.code, status: appError.httpStatusCode, details: appError.details },
        'request rejected',
      );
    }

    const response = formatError(appError, {
      requestId: req.id ?? null,
      debug:
        serverError && !isProduction
          ? { message: err?.message, stack: err?.stack?.split('\n').slice(0, 6) }
          : null,
    });

    if (res.headersSent) return next(err);

    for (const [name, value] of Object.entries(response.headers ?? {})) res.setHeader(name, value);
    return res.status(response.statusCode).json(response.body);
  };
}

function formatZodIssues(err) {
  return err.issues.map((issue) => ({
    field: issue.path.join('.') || '(root)',
    code: issue.code,
    message: issue.message,
  }));
}
