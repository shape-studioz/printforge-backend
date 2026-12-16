/**
 * Opaque keyset cursors — the Printforge equivalent of what `common-use-cases` is at
 * Salesmate: logic several use cases share, with no feature of its own.
 *
 * Offset paging breaks the moment someone posts while you scroll: rows shift down and
 * you see the same post twice. A cursor carries the sort value and the id of the last
 * row, so the next page is `WHERE (sort, id) < (…)` and is stable under inserts.
 *
 * The encoding is base64url JSON, opaque by convention, not a security boundary — so
 * nothing secret goes in it.
 */
import { BadRequestError } from '../../errors/bad-request.error.js';

export function encodeCursor(payload) {
  if (payload === null || payload === undefined) return null;
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(cursor) {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null) throw new Error('not an object');
    return parsed;
  } catch {
    throw new BadRequestError('The cursor is not valid. Start from the first page.', 'INVALID_CURSOR');
  }
}

/**
 * Fetch `limit + 1` rows, call this, get the page and the next cursor.
 * One extra row is how you know there is a next page without a COUNT.
 */
export function buildPage(rows, limit, toCursor) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore && items.length ? encodeCursor(toCursor(items[items.length - 1])) : null;
  return { items, nextCursor };
}
