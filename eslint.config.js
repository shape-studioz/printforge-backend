import js from '@eslint/js';

/**
 * The dependency rule, enforced.
 *
 *   infrastructure ──> adapters ──> application ──> domain
 *
 * Each layer may import inward and sideways, never outward. Without a rule that fails
 * the build, this is a convention somebody notices in review a month later — by which
 * time a use case imports `pg` and the whole point of the structure is gone.
 *
 * The messages say *what to do instead*, because an error that only says "forbidden"
 * tends to be worked around rather than understood.
 */
const DEPENDENCY_RULE = {
  domain: {
    patterns: [
      {
        group: [
          '**/application/**',
          '**/adapters/**',
          '**/infrastructure/**',
          '**/utilities/**',
          '../../application/*',
          '../application/*',
        ],
        message:
          'domain/ imports nothing. No database, no HTTP, no config, no logger. ' +
          'If a rule needs a value from outside, the caller passes it in — see how ' +
          'assertUploadAllowed() takes its size limits as an argument.',
      },
      {
        group: ['pg', 'express', 'zod', 'pino', 'jsonwebtoken', 'argon2', '@google-cloud/*', 'google-auth-library'],
        message:
          'domain/ has no third-party dependencies. A rule that needs zod to be stated ' +
          'is a transport concern and belongs in adapters/inputs/http/validators/.',
      },
    ],
  },
  application: {
    patterns: [
      {
        group: ['**/adapters/**', '**/infrastructure/**', '../../adapters/*', '../../infrastructure/*'],
        message:
          'application/ depends on its own ports, never on an implementation. Declare what ' +
          'you need in application/repositories/ or application/services/, and let ' +
          'infrastructure/container.js decide which adapter provides it.',
      },
      {
        group: ['pg', 'express', '@google-cloud/*', 'google-auth-library', 'jsonwebtoken', 'argon2'],
        message:
          'application/ must not know which technology is in use. That import belongs in ' +
          'an adapter under adapters/service-providers/.',
      },
    ],
  },
  adapters: {
    patterns: [
      {
        group: ['**/infrastructure/http/middleware/**', '**/infrastructure/container.js'],
        message:
          'adapters/ must not reach up into the composition root. Take it as an argument — ' +
          'that is why the route factories receive { controllers, middleware, callback }.',
      },
    ],
  },
};

export default [
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        process: 'readonly',
        Buffer: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        URL: 'readonly',
        fetch: 'readonly',
        AbortController: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_|^next$', varsIgnorePattern: '^_' }],
      'no-console': ['error', { allow: ['error'] }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },

  { files: ['src/domain/**/*.js'], rules: { 'no-restricted-imports': ['error', DEPENDENCY_RULE.domain] } },
  { files: ['src/application/**/*.js'], rules: { 'no-restricted-imports': ['error', DEPENDENCY_RULE.application] } },
  { files: ['src/adapters/**/*.js'], rules: { 'no-restricted-imports': ['error', DEPENDENCY_RULE.adapters] } },

  { ignores: ['node_modules/', 'coverage/'] },
];
