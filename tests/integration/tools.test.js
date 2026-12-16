/**
 * The maker's own tools: the print log, the filament shelf, the cost calculator.
 *
 * The rules worth holding down are the ones about the shelf. Grams move only with a row
 * that explains them, a spool can never go negative or overfill, and logging a print
 * that names a spool takes the filament off it — because the alternative is two numbers
 * that disagree and a person who trusts the wrong one.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, stopTestServer, api } from '../helpers/app.js';
import { testEmail, cleanupTestUsers } from '../helpers/db.js';

let baseUrl;
const PASSWORD = 'correct horse battery staple';
const json = (body) => JSON.stringify(body);

before(async () => {
  baseUrl = await startTestServer();
  await cleanupTestUsers();
});

after(async () => {
  await cleanupTestUsers();
  await stopTestServer();
});

async function signUp(displayName = 'Tools Tester') {
  const { body } = await api(baseUrl, '/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: json({ email: testEmail(), password: PASSWORD, displayName }),
  });
  const token = body.data.tokens.accessToken;
  const call = (path, options = {}) =>
    api(baseUrl, path, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  return { userId: body.data.user.id, call };
}

async function addSpool(call, overrides = {}) {
  const { status, body } = await call('/v1/tools/spools', {
    method: 'POST',
    body: json({ brand: 'Prusament', colorName: 'Galaxy Black', totalGrams: 1000, cost: 24.99, ...overrides }),
  });
  assert.equal(status, 201);
  return body.data;
}

test('a new spool starts full and prices itself per kilo', async () => {
  const { call } = await signUp('Spool Owner');
  const spool = await addSpool(call);

  assert.equal(spool.totalGrams, 1000);
  assert.equal(spool.remainingGrams, 1000);
  assert.equal(spool.percentRemaining, 100);
  assert.equal(spool.usedGrams, 0);
  assert.equal(spool.cost.amount, 24.99);
  assert.equal(spool.costPerKg.amount, 24.99);
  assert.equal(spool.isFinished, false);
});

test('using filament moves the shelf and leaves a row behind', async () => {
  const { call } = await signUp('User Of Filament');
  const spool = await addSpool(call);

  const { status, body } = await call(`/v1/tools/spools/${spool.id}/usage`, {
    method: 'POST',
    body: json({ grams: 180, note: 'Benchy batch' }),
  });

  assert.equal(status, 201);
  assert.equal(body.data.usage.grams, 180);
  assert.equal(body.data.spool.remainingGrams, 820);
  assert.equal(body.data.spool.usedGrams, 180);

  const history = await call(`/v1/tools/spools/${spool.id}/usage`);
  assert.equal(history.body.data.length, 1);
  assert.equal(history.body.data[0].note, 'Benchy batch');
});

test('a spool cannot be taken below empty', async () => {
  const { call } = await signUp('Optimist');
  const spool = await addSpool(call, { totalGrams: 100 });

  const { status, body } = await call(`/v1/tools/spools/${spool.id}/usage`, {
    method: 'POST',
    body: json({ grams: 400 }),
  });

  assert.equal(status, 400);
  assert.equal(body.error.code, 'SPOOL_INSUFFICIENT');

  const after = await call(`/v1/tools/spools/${spool.id}`);
  assert.equal(after.body.data.remainingGrams, 100, 'a refused write changes nothing');
});

test('a correction is a negative row, not an edit', async () => {
  const { call } = await signUp('Careful Weigher');
  const spool = await addSpool(call);

  await call(`/v1/tools/spools/${spool.id}/usage`, { method: 'POST', body: json({ grams: 200 }) });
  const { status, body } = await call(`/v1/tools/spools/${spool.id}/usage`, {
    method: 'POST',
    body: json({ grams: -50, note: 'Weighed it: over-counted' }),
  });

  assert.equal(status, 201);
  assert.equal(body.data.spool.remainingGrams, 850);

  const history = await call(`/v1/tools/spools/${spool.id}/usage`);
  assert.equal(history.body.data.length, 2, 'the mistake and the fix both stay visible');
});

test('putting back more than the spool held is refused', async () => {
  const { call } = await signUp('Overfiller');
  const spool = await addSpool(call, { totalGrams: 500 });

  const { status, body } = await call(`/v1/tools/spools/${spool.id}/usage`, {
    method: 'POST',
    body: json({ grams: -10 }),
  });

  assert.equal(status, 400);
  assert.equal(body.error.code, 'SPOOL_OVERFILL');
});

test('logging a print deducts from the spool it names', async () => {
  const { call } = await signUp('Logger');
  const spool = await addSpool(call);

  const { status, body } = await call('/v1/tools/logs', {
    method: 'POST',
    body: json({
      title: 'Cable clips, batch of twelve',
      spoolId: spool.id,
      weightGrams: 95,
      durationMinutes: 240,
      result: 'success',
    }),
  });

  assert.equal(status, 201);
  assert.equal(body.data.spool.id, spool.id);

  const after = await call(`/v1/tools/spools/${spool.id}`);
  assert.equal(after.body.data.remainingGrams, 905);

  const usage = await call(`/v1/tools/spools/${spool.id}/usage`);
  assert.equal(usage.body.data[0].grams, 95);
  assert.equal(usage.body.data[0].printLog.title, 'Cable clips, batch of twelve');
});

test('a logged print is priced from the spool and the saved settings', async () => {
  const { call } = await signUp('Accountant');
  await call('/v1/tools/costs/defaults', {
    method: 'PUT',
    body: json({ electricityPerKwh: 0.3, printerWatts: 200, failureMarginPercent: 0 }),
  });
  const spool = await addSpool(call, { totalGrams: 1000, cost: 20 });

  const { body } = await call('/v1/tools/logs', {
    method: 'POST',
    body: json({ title: 'Priced print', spoolId: spool.id, weightGrams: 100, durationMinutes: 600 }),
  });

  // 100 g off a £20 kilo is £2.00; ten hours at 200 W and 30p a unit is £0.60.
  assert.equal(body.data.cost.material.amount, 2);
  assert.equal(body.data.cost.electricity.amount, 0.6);
  assert.equal(body.data.cost.total.amount, 2.6);
});

test('typed costs win over the calculator', async () => {
  const { call } = await signUp('Knows Better');
  const spool = await addSpool(call);

  const { body } = await call('/v1/tools/logs', {
    method: 'POST',
    body: json({
      title: 'Quoted job',
      spoolId: spool.id,
      weightGrams: 100,
      durationMinutes: 120,
      materialCost: 5,
      otherCost: 1.5,
    }),
  });

  assert.equal(body.data.cost.material.amount, 5);
  assert.equal(body.data.cost.other.amount, 1.5);
  assert.equal(body.data.cost.total.amount, 6.5);
});

test('a failure reason without a failure is refused', async () => {
  const { call } = await signUp('Confused Form');
  const { status } = await call('/v1/tools/logs', {
    method: 'POST',
    body: json({ title: 'Went fine', result: 'success', failureReason: 'warped corner' }),
  });

  assert.equal(status, 422);
});

test('the summary counts failures and hours over a window', async () => {
  const { call } = await signUp('Dashboard Reader');

  await call('/v1/tools/logs', {
    method: 'POST',
    body: json({ title: 'One', result: 'success', durationMinutes: 60, weightGrams: 20 }),
  });
  await call('/v1/tools/logs', {
    method: 'POST',
    body: json({ title: 'Two', result: 'failed', failureReason: 'Lifted off the bed', durationMinutes: 30 }),
  });
  await call('/v1/tools/logs', {
    method: 'POST',
    body: json({ title: 'Three', result: 'success', durationMinutes: 90 }),
  });

  const { body } = await call('/v1/tools/logs/summary?days=30');
  assert.equal(body.data.total, 3);
  assert.equal(body.data.successes, 2);
  assert.equal(body.data.failures, 1);
  assert.equal(body.data.failureRatePercent, 33);
  assert.equal(body.data.totalMinutes, 180);
  assert.equal(body.data.totalGrams, 20);
});

test('the estimate matches what the log would be charged', async () => {
  const { call } = await signUp('Planner');
  await call('/v1/tools/costs/defaults', {
    method: 'PUT',
    body: json({ electricityPerKwh: 0.3, printerWatts: 200, failureMarginPercent: 10 }),
  });
  const spool = await addSpool(call, { totalGrams: 1000, cost: 20 });

  const { body } = await call(
    `/v1/tools/costs/estimate?grams=100&durationMinutes=600&spoolId=${spool.id}`,
  );

  assert.equal(body.data.material.amount, 2);
  assert.equal(body.data.electricity.amount, 0.6);
  assert.equal(body.data.failureMargin.amount, 0.26);
  assert.equal(body.data.total.amount, 2.86);
});

test('settings read back before they are ever saved', async () => {
  const { call } = await signUp('Never Opened Settings');
  const { status, body } = await call('/v1/tools/costs/defaults');

  assert.equal(status, 200);
  assert.equal(body.data.isDefault, true);
  assert.equal(body.data.printerWatts, 120);
});

test('saving one setting leaves the others alone', async () => {
  const { call } = await signUp('One Field At A Time');
  await call('/v1/tools/costs/defaults', { method: 'PUT', body: json({ printerWatts: 350 }) });
  const { body } = await call('/v1/tools/costs/defaults', {
    method: 'PUT',
    body: json({ failureMarginPercent: 15 }),
  });

  assert.equal(body.data.printerWatts, 350);
  assert.equal(body.data.failureMarginPercent, 15);
  assert.equal(body.data.isDefault, false);
});

test('the shelf filters to what is still usable', async () => {
  const { call } = await signUp('Shelf Browser');
  const open = await addSpool(call, { brand: 'Open One', totalGrams: 1000 });
  const empty = await addSpool(call, { brand: 'Empty One', totalGrams: 200 });
  await call(`/v1/tools/spools/${empty.id}/usage`, { method: 'POST', body: json({ grams: 200 }) });

  const { body } = await call('/v1/tools/spools?filter=open');
  const ids = body.data.map((s) => s.id);
  assert.ok(ids.includes(open.id));
  assert.ok(!ids.includes(empty.id), 'an empty spool is off the open shelf');

  const finished = await call('/v1/tools/spools?filter=finished');
  assert.deepEqual(finished.body.data.map((s) => s.id), [empty.id]);
});

test('nobody else can read your workshop', async () => {
  const mine = await signUp('Owner');
  const theirs = await signUp('Stranger');
  const spool = await addSpool(mine.call);

  const read = await theirs.call(`/v1/tools/spools/${spool.id}`);
  assert.equal(read.status, 404, 'not 403: a stranger learns nothing about what exists');

  const write = await theirs.call(`/v1/tools/spools/${spool.id}/usage`, {
    method: 'POST',
    body: json({ grams: 10 }),
  });
  assert.equal(write.status, 404);
});
