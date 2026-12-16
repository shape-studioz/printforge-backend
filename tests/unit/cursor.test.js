import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeCursor, decodeCursor, buildPage } from '../../src/application/common/pagination/keyset-cursor.js';

test('a cursor round-trips', () => {
  const payload = { rank: 0, brand: 'Creality', model: 'Ender-3', id: 'creality-ender-3' };
  assert.deepEqual(decodeCursor(encodeCursor(payload)), payload);
});

test('an empty cursor is null, a malformed one is a 400', () => {
  assert.equal(decodeCursor(null), null);
  assert.equal(decodeCursor(''), null);
  assert.throws(() => decodeCursor('not-base64-json'), { code: 'INVALID_CURSOR' });
});

test('buildPage keeps `limit` rows and emits a cursor only when a row was held back', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const full = buildPage(rows, 2, (r) => ({ id: r.id }));
  assert.equal(full.items.length, 2);
  assert.deepEqual(decodeCursor(full.nextCursor), { id: 'b' });

  const last = buildPage([{ id: 'a' }], 2, (r) => ({ id: r.id }));
  assert.equal(last.items.length, 1);
  assert.equal(last.nextCursor, null);
});
