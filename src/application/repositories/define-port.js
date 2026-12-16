/**
 * Ports, in a language without interfaces.
 *
 * Rust states a port as a trait and the compiler refuses an adapter that does not
 * implement it. JavaScript cannot do that, so the next best thing is to state the
 * contract as data and check it once, at wiring time, in `infrastructure/container.js`.
 *
 * The point is *when* the failure happens. Without this, a repository missing a method
 * is a `TypeError: x.findById is not a function` on some endpoint at 2am. With it, the
 * process refuses to start and names the missing method.
 */
export function definePort(name, methods) {
  const required = Object.freeze([...methods]);

  return Object.freeze({
    name,
    methods: required,

    /**
     * Throws unless `implementation` provides every method the port declares.
     * Extra methods are fine — an adapter may offer more than the contract.
     */
    assertImplements(implementation) {
      if (!implementation || typeof implementation !== 'object') {
        throw new Error(`${name}: expected an object implementing the port, got ${typeof implementation}.`);
      }

      const missing = required.filter((method) => typeof implementation[method] !== 'function');

      if (missing.length) {
        throw new Error(
          `${name}: the adapter is missing ${missing.length} method(s): ${missing.join(', ')}. ` +
            `A port is the contract a use case depends on — implement them or remove them from the port.`,
        );
      }

      return implementation;
    },

    /**
     * A fake with every method present, for testing a use case without a database.
     * Each method throws unless the test overrides it, so an unexpected call is loud
     * rather than an undefined that quietly flows onward.
     */
    createFake(overrides = {}) {
      const fake = {};
      for (const method of required) {
        fake[method] =
          overrides[method] ??
          (async () => {
            throw new Error(`${name}.${method}() was called but the test did not stub it.`);
          });
      }
      return Object.assign(fake, overrides);
    },
  });
}
