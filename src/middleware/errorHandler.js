/**
 * The single place that turns a thrown thing into an HTTP response.
 *
 * Client errors are echoed with their code and details so the app can branch on
 * `error.code` instead of parsing prose. Server errors are logged in full and answered
 * with a generic message — a stack trace or a Postgres constraint name is not something
 * an untrusted client gets to see.
 */
import { ZodError } from 'zod';
import { AppError, ValidationError } from '../shared/errors/index.js';
import { createLogger } from '../shared/logger/index.js';
import config from '../config/index.js';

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

// eslint-disable-next-line no-unused-vars -- express identifies error middleware by arity
export function errorHandler(err, req, res, next) {
  let appError = err;

  if (err instanceof ZodError) {
    appError = new ValidationError(formatZodIssues(err));
  } else if (!(err instanceof AppError)) {
    if (err?.type === 'entity.parse.failed') {
      appError = new AppError('The request body is not valid JSON.', { status: 400, code: 'INVALID_JSON' });
    } else if (err?.type === 'entity.too.large') {
      appError = new AppError('The request body is too large.', { status: 413, code: 'PAYLOAD_TOO_LARGE' });
    } else {
      appError = new AppError(err?.message ?? 'Unexpected error', {
        status: err?.status ?? err?.statusCode ?? 500,
        code: 'INTERNAL_ERROR',
        cause: err,
        expose: false,
      });
    }
  }

  const payload = {
    code: appError.code,
    message: appError.expose ? appError.message : 'Something went wrong on our side. Please try again.',
    details: appError.expose ? appError.details : null,
    requestId: req.id ?? null,
  };

  if (appError.status >= 500) {
    log.error({ err: { message: err?.message, stack: err?.stack, code: appError.code }, status: appError.status }, 'request failed');
    if (!config.isProduction) payload.debug = { message: err?.message, stack: err?.stack?.split('\n').slice(0, 6) };
  } else {
    log.warn({ code: appError.code, status: appError.status, details: appError.details }, 'request rejected');
  }

  if (appError.status === 429 && appError.details?.retryAfterSeconds) {
    res.setHeader('Retry-After', String(appError.details.retryAfterSeconds));
  }

  if (res.headersSent) return next(err);
  return res.status(appError.status).json({ error: payload });
}

function formatZodIssues(err) {
  return err.issues.map((issue) => ({
    field: issue.path.join('.') || '(root)',
    code: issue.code,
    message: issue.message,
  }));
}
