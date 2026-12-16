/**
 * A repository is the port's surface over a data-access object.
 *
 * `delegate` builds exactly the methods the port declares and nothing else. That
 * narrowing is the point: `user.db.js` also offers `getPasswordHashByEmail`, which the
 * login use case has no business reaching for through the repository, and a method that
 * is not on the port cannot quietly become load-bearing.
 *
 * Pass `overrides` for the methods that need more than a pass-through — mapping a row
 * to a domain entity, or composing two statements.
 */
export function delegate(port, source, overrides = {}) {
  const repository = {};

  for (const method of port.methods) {
    if (method in overrides) {
      repository[method] = overrides[method];
      continue;
    }
    if (typeof source[method] !== 'function') {
      throw new Error(
        `${port.name}: cannot delegate "${method}" — the data-access object does not define it. ` +
          'Either add the query or override it here.',
      );
    }
    repository[method] = (...args) => source[method](...args);
  }

  return port.assertImplements(repository);
}
