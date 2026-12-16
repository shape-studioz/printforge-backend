/**
 * The domain layer.
 *
 * Nothing in here imports anything from `application/`, `adapters/` or
 * `infrastructure/` — not the database, not express, not config. That is the one rule
 * that makes the rest of the architecture worth having, and eslint enforces it.
 */
export * from './entities/index.js';
export * from './value-objects/index.js';
export * from './constants/index.js';
export * from './errors.js';
