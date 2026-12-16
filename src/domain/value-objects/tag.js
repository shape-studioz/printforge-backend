/**
 * A tag.
 *
 * Normalised hard, because tags only work if "Bed Adhesion", "bed-adhesion" and
 * "bed adhesion" are one tag. Free-text tags that are not folded produce a tag cloud
 * where the same idea appears four times and none of them has enough posts to be useful.
 */
import { DomainError } from '../errors.js';

const MAX_LENGTH = 30;
const MIN_LENGTH = 2;

/** "Bed Adhesion!" → "bed-adhesion" */
export function normaliseTag(raw) {
  return String(raw ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_LENGTH)
    .replace(/-+$/, '');
}

export function makeTag(raw) {
  const value = normaliseTag(raw);
  if (value.length < MIN_LENGTH) {
    throw new DomainError(`"${raw}" is not a usable tag.`, 'TAG_INVALID');
  }
  return Object.freeze({ value, toString: () => value });
}

/**
 * Normalises a whole list, drops anything unusable and de-duplicates.
 *
 * Deliberately forgiving: a tag the person typed badly should not fail the post they
 * spent five minutes writing. Order is preserved so the first tag stays the primary one.
 */
export function normaliseTags(raw = []) {
  const seen = new Set();
  const out = [];
  for (const candidate of raw) {
    const value = normaliseTag(candidate);
    if (value.length < MIN_LENGTH || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}
