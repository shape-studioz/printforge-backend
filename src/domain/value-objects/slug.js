/**
 * A community's address.
 *
 * Lowercase, hyphenated, 3–40 characters, and **immutable once taken**. Links into a
 * community get shared in chat and baked into deep links; a slug that can be renamed is
 * a link that dies, and the person who posted it never finds out.
 *
 * Reserved words are refused so that `/communities/new` can never be a community.
 */
import { DomainValidationError } from '../errors.js';

const SHAPE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

const RESERVED = new Set([
  'new',
  'create',
  'edit',
  'admin',
  'api',
  'me',
  'search',
  'explore',
  'feed',
  'settings',
  'about',
  'help',
  'support',
  'mod',
  'moderator',
  'official',
  'printforge',
]);

/** "Creality Ender 3 Owners!" → "creality-ender-3-owners". */
export function normaliseSlug(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

export function makeSlug(value, { field = 'slug' } = {}) {
  const slug = normaliseSlug(value);

  if (!SHAPE.test(slug)) {
    throw new DomainValidationError([
      { field, message: 'Use 3 to 40 letters, numbers or hyphens.' },
    ]);
  }
  if (RESERVED.has(slug)) {
    throw new DomainValidationError([{ field, message: 'That name is reserved.' }]);
  }

  return slug;
}

export { RESERVED as RESERVED_SLUGS };
