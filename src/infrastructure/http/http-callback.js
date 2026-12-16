/**
 * The adapter between express and a controller.
 *
 * Express hands us a `req` with a socket, a parser, forty express-specific helpers and
 * a mutable `res`. A controller gets a plain object and returns a plain object. This
 * file is the only place the translation happens, which is what lets every controller
 * in `adapters/inputs/http/controllers/` be called from a test with a literal.
 *
 * Salesmate's Node services call this `http-callback.js` for the same reason, and the
 * name is kept so the two are recognisably the same idea.
 */

/** express `req` → the framework-agnostic request a controller sees. */
export function toHttpRequest(req) {
  return {
    method: req.method,
    path: req.path,
    params: req.params,
    // `validate` parks the parsed query on `validatedQuery`, because `req.query` is a
    // getter in express 5 and cannot be reassigned.
    query: req.validatedQuery ?? req.query,
    body: req.body,
    headers: req.headers,
    ip: req.ip,
    user: req.user ?? null,

    /**
     * Everything a use case needs about *this call* that is not its input: who, from
     * where, and under which request id. Passing this instead of `req` is what keeps
     * express out of the application layer.
     */
    context: {
      requestId: req.id ?? null,
      ip: req.ip ?? null,
      userAgent: req.get?.('user-agent') ?? null,
      appVersion: req.get?.('x-app-version') ?? null,
      userId: req.user?.id ?? null,
      sessionId: req.user?.sessionId ?? null,
    },
  };
}

/**
 * Wraps a controller as an express handler.
 *
 * A rejected promise goes to `next`, so the one error middleware stays the only place
 * that turns a thrown thing into a status code.
 */
export function makeHttpCallback() {
  return function callback(controller) {
    return async function handle(req, res, next) {
      try {
        const result = await controller(toHttpRequest(req));
        if (!result) return next();

        if (result.headers) {
          for (const [name, value] of Object.entries(result.headers)) {
            if (value !== undefined && value !== null) res.setHeader(name, value);
          }
        }

        if (result.body === null || result.body === undefined) return res.status(result.statusCode).end();
        return res.status(result.statusCode).json(result.body);
      } catch (err) {
        return next(err);
      }
    };
  };
}
