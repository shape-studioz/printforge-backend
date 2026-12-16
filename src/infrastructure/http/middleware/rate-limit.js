/**
 * Rate limits.
 *
 * Keyed by user id when signed in and by IP otherwise, so one abusive account cannot
 * hide behind a shared NAT and a shared office IP does not throttle a whole team.
 *
 * The in-memory store is correct for a single instance. Running more than one replica
 * means swapping in the Redis store here, and nowhere else.
 */
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { RateLimitError } from '../../../application/errors/index.js';

export function makeRateLimiters({ isTest = false } = {}) {
  function keyGenerator(req) {
    return req.user?.id ?? ipKeyGenerator(req.ip);
  }

  function make({ windowMs, limit, name, keyBy }) {
    return rateLimit({
      windowMs,
      limit: isTest ? 1_000_000 : limit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      keyGenerator: keyBy ?? keyGenerator,
      handler: (req, res, next) => {
        next(new RateLimitError(`Too many ${name} attempts. Try again shortly.`, Math.ceil(windowMs / 1000)));
      },
    });
  }

  return {
    /** Everything, as a backstop against a runaway client. */
    global: make({ windowMs: 60_000, limit: 300, name: 'request' }),
    /** Credential endpoints. Tight, because this is where brute force happens. */
    auth: make({ windowMs: 60_000, limit: 10, name: 'sign-in' }),
    /** Account creation and password-reset mail. */
    signup: make({ windowMs: 60 * 60_000, limit: 20, name: 'signup' }),
    /** Anything that creates content, to blunt spam runs. */
    write: make({ windowMs: 60_000, limit: 60, name: 'write' }),
    /** Signed-URL minting — each one is a billable storage operation. */
    upload: make({ windowMs: 60_000, limit: 30, name: 'upload' }),

    /**
     * A second key on top of IP, e.g. the email being tried. Stops one attacker
     * rotating IPs against a single account.
     */
    perField({ windowMs, limit, name, field }) {
      return make({
        windowMs,
        limit,
        name,
        keyBy: (req) => `${name}:${String(req.body?.[field] ?? '').toLowerCase() || ipKeyGenerator(req.ip)}`,
      });
    },
  };
}
