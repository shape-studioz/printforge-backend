import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsvRecords } from '../../src/utilities/csv.js';
import { normaliseSearch } from '../../src/domain/entities/catalog.entity.js';

test('parseCsvRecords maps the header row onto keys and trims', () => {
  const records = parseCsvRecords('id,brand,model\n ender-3 , Creality , Ender-3 \n');
  assert.deepEqual(records, [{ id: 'ender-3', brand: 'Creality', model: 'Ender-3' }]);
});

test('parseCsvRecords handles quoted fields, embedded commas and doubled quotes', () => {
  const records = parseCsvRecords('id,note\n1,"a, b"\n2,"he said ""hi"""\n');
  assert.equal(records[0].note, 'a, b');
  assert.equal(records[1].note, 'he said "hi"');
});

test('parseCsvRecords ignores blank lines and CRLF', () => {
  const records = parseCsvRecords('id,name\r\n1,PLA\r\n\r\n2,PETG\r\n');
  assert.equal(records.length, 2);
  assert.equal(records[1].name, 'PETG');
});

// This is the one that matters: if it drifts from Csv.normalise in the Android app, a
// search typed on the phone hits different rows than the same search against the API.
test('normaliseSearch matches the app: hyphens and underscores fold to one space, lowercased', () => {
  assert.equal(normaliseSearch('Ender-3 V3 SE'), 'ender 3 v3 se');
  assert.equal(normaliseSearch('  Bambu__Lab   A1  '), 'bambu lab a1');
  assert.equal(normaliseSearch('X1-Carbon'), 'x1 carbon');
  assert.equal(normaliseSearch(''), '');
  assert.equal(normaliseSearch('\tPrusa\tMK4\t'), 'prusa mk4');
});
