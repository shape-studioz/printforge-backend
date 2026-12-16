/**
 * Zod at the edge.
 *
 * `validate({ body, query, params })` parses, **replaces** the request value with the
 * parsed one, and throws a 422 listing every bad field at once. Because the parsed
 * value replaces the raw one, everything downstream works with coerced, stripped,
 * known-shaped data — a controller never re-checks `typeof`.
 */
import { ValidationError } from '../../../application/errors/index.js';

export function validate(schemas) {
  return function validateRequest(req, res, next) {
    const issues = [];

    for (const source of ['params', 'query', 'body']) {
      const schema = schemas[source];
      if (!schema) continue;
      const result = schema.safeParse(req[source] ?? (source === 'body' ? {} : undefined));
      if (result.success) {
        // `req.query` is a getter in express 5, so park the parsed value beside it.
        if (source === 'query') {
          Object.defineProperty(req, 'validatedQuery', { value: result.data, writable: true, configurable: true });
        } else {
          req[source] = result.data;
        }
      } else {
        issues.push(
          ...result.error.issues.map((issue) => ({
            field: `${source}.${issue.path.join('.')}`.replace(/\.$/, ''),
            code: issue.code,
            message: issue.message,
          })),
        );
      }
    }

    if (issues.length) return next(new ValidationError(issues));
    return next();
  };
}
