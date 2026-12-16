/**
 * The response envelope. Every successful response in this API looks the same, so the
 * Android client has exactly one body shape to parse and one place to read paging from.
 *
 *   { "data": … }                                   a single resource
 *   { "data": [...], "meta": { "nextCursor": … } }   a page
 *
 * A controller returns a plain object — `{ statusCode, body, headers }` — and never
 * touches `res`. That is what makes a controller callable from a test, a queue consumer
 * or a cron without an HTTP server anywhere in sight, which is the same reason the
 * Salesmate Node services do it this way.
 */
export function ok(data, { headers } = {}) {
  return { statusCode: 200, body: { data }, headers };
}

export function created(data, { headers } = {}) {
  return { statusCode: 201, body: { data }, headers };
}

export function noContent({ headers } = {}) {
  return { statusCode: 204, body: null, headers };
}

export function notModified({ headers } = {}) {
  return { statusCode: 304, body: null, headers };
}

export function page(items, { nextCursor = null, total = null, headers, ...rest } = {}) {
  return {
    statusCode: 200,
    headers,
    body: {
      data: items,
      meta: { nextCursor, count: items.length, ...(total === null ? {} : { total }), ...rest },
    },
  };
}

/**
 * The error envelope. The one place an `ApplicationError` becomes a body.
 *
 * Client errors are echoed with their code and details so the app can branch on
 * `error.code` instead of parsing prose. Server errors are answered with a generic
 * message — a stack trace or a Postgres constraint name is not something an untrusted
 * client gets to see.
 */
export function formatError(appError, { requestId = null, debug = null } = {}) {
  const payload = {
    code: appError.code,
    message: appError.expose ? appError.message : 'Something went wrong on our side. Please try again.',
    details: appError.expose ? appError.details : null,
    requestId,
  };
  if (debug) payload.debug = debug;

  const headers = {};
  if (appError.httpStatusCode === 429 && appError.details?.retryAfterSeconds) {
    headers['Retry-After'] = String(appError.details.retryAfterSeconds);
  }

  return { statusCode: appError.httpStatusCode, body: { error: payload }, headers };
}
