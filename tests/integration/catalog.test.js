import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, stopTestServer, api } from '../helpers/app.js';

let baseUrl;

before(async () => {
  baseUrl = await startTestServer();
});

after(async () => {
  await stopTestServer();
});

test('GET /v1/catalog/version reports a version per catalog', async () => {
  const { status, body } = await api(baseUrl, '/v1/catalog/version');
  assert.equal(status, 200);
  for (const catalog of ['printers', 'materials', 'symptoms']) {
    assert.ok(body.data[catalog].version >= 1, `${catalog} has a version`);
    assert.ok(body.data[catalog].rowCount > 0, `${catalog} is seeded`);
  }
});

test('an unfiltered printer list is cacheable and answers 304 on a matching ETag', async () => {
  const first = await api(baseUrl, '/v1/catalog/printers?limit=20');
  const etag = first.headers.get('etag');
  assert.ok(etag, 'sends an ETag');

  const second = await api(baseUrl, '/v1/catalog/printers?limit=20', { headers: { 'If-None-Match': etag } });
  assert.equal(second.status, 304);
});

test('a search is not served from the catalog version validator', async () => {
  // Express still sends its own content-hash ETag, which is correct — a search result
  // is cacheable by its own bytes. What must never happen is a filtered result carrying
  // the catalog-wide validator, because then one query's rows would satisfy another's
  // If-None-Match and the client would show the wrong list.
  const { headers } = await api(baseUrl, '/v1/catalog/printers?q=ender&limit=5');
  const etag = headers.get('etag');
  assert.ok(etag, 'a response is still cacheable by content');
  assert.doesNotMatch(etag, /printers-\d+/, 'must not reuse the catalog validator');

  const unfiltered = await api(baseUrl, '/v1/catalog/printers?limit=5');
  assert.match(unfiltered.headers.get('etag'), /printers-\d+/, 'the unfiltered list does use it');
});

test('search normalises the query the same way the app does', async () => {
  const hyphenated = await api(baseUrl, '/v1/catalog/printers?q=Ender-3%20V3&limit=5');
  const spaced = await api(baseUrl, '/v1/catalog/printers?q=ender%203%20v3&limit=5');
  assert.deepEqual(
    hyphenated.body.data.map((p) => p.id),
    spaced.body.data.map((p) => p.id),
  );
  assert.ok(hyphenated.body.data.length > 0);
});

test('search ranks prefix matches above mid-string ones', async () => {
  const { body } = await api(baseUrl, '/v1/catalog/printers?q=a1&limit=10');
  const ids = body.data.map((p) => p.id);
  assert.equal(ids[0], 'bambu-lab-a1', 'the A1 comes before machines that merely contain "a1"');
});

test('paging walks the whole result set without repeats or gaps', async () => {
  const all = await api(baseUrl, '/v1/catalog/printers?q=ender&limit=100');
  const expected = all.body.data.map((p) => p.id);

  const walked = [];
  let cursor = null;
  for (let guard = 0; guard < 50; guard += 1) {
    const url = `/v1/catalog/printers?q=ender&limit=7${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const { body } = await api(baseUrl, url);
    walked.push(...body.data.map((p) => p.id));
    cursor = body.meta.nextCursor;
    if (!cursor) break;
  }

  assert.deepEqual(walked, expected, 'cursor paging returns the same rows in the same order');
  assert.equal(new Set(walked).size, walked.length, 'no row appears twice');
});

test('a bad cursor is rejected rather than silently restarting', async () => {
  const { status, body } = await api(baseUrl, '/v1/catalog/printers?cursor=garbage');
  assert.equal(status, 400);
  assert.equal(body.error.code, 'INVALID_CURSOR');
});

test('materials filter by technology', async () => {
  const { body } = await api(baseUrl, '/v1/catalog/materials?tech=RESIN');
  assert.ok(body.data.length > 0);
  assert.ok(body.data.every((m) => m.technology === 'RESIN'));
});

test('symptoms come back grouped by taxonomy group', async () => {
  const { body } = await api(baseUrl, '/v1/catalog/symptoms');
  assert.ok(Array.isArray(body.data));
  assert.ok(body.data[0].name, 'a group has a name');
  assert.ok(body.data[0].symptoms.length > 0);
});

test('an unknown printer is a 404 with a machine-readable code', async () => {
  const { status, body } = await api(baseUrl, '/v1/catalog/printers/does-not-exist');
  assert.equal(status, 404);
  assert.equal(body.error.code, 'NOT_FOUND');
  assert.ok(body.error.requestId, 'every error carries the request id');
});

test('an invalid enum is a 422 listing the field', async () => {
  const { status, body } = await api(baseUrl, '/v1/catalog/materials?tech=XYZ');
  assert.equal(status, 422);
  assert.equal(body.error.code, 'VALIDATION_FAILED');
  assert.equal(body.error.details[0].field, 'query.tech');
});
