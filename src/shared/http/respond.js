/**
 * The response envelope. Every successful response in this API looks the same, so the
 * Android client has exactly one body shape to parse and one place to read paging from.
 *
 *   { "data": … }                                   single resource
 *   { "data": [...], "meta": { "nextCursor": … } }   a page
 */
export function ok(res, data, meta) {
  return res.status(200).json(meta === undefined ? { data } : { data, meta });
}

export function created(res, data, meta) {
  return res.status(201).json(meta === undefined ? { data } : { data, meta });
}

export function noContent(res) {
  return res.status(204).end();
}

export function page(res, items, { nextCursor = null, total = null, ...rest } = {}) {
  return res.status(200).json({
    data: items,
    meta: { nextCursor, count: items.length, ...(total === null ? {} : { total }), ...rest },
  });
}

/**
 * Wraps an async route handler so a rejected promise reaches the error middleware.
 * Express 5 forwards rejections on its own, but being explicit keeps the intent visible
 * and keeps handlers working if one is ever mounted on a plain router.
 */
export function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
