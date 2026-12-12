import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, stopTestServer, api } from '../helpers/app.js';
import { testEmail, cleanupTestUsers } from '../helpers/db.js';

let baseUrl;
const PASSWORD = 'correct horse battery staple';

before(async () => {
  baseUrl = await startTestServer();
  await cleanupTestUsers();
});

after(async () => {
  await cleanupTestUsers();
  await stopTestServer();
});

async function signUp() {
  const email = testEmail();
  const { body } = await api(baseUrl, '/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, displayName: 'Profile Tester' }),
  });
  const token = body.data.tokens.accessToken;
  const call = (path, options = {}) =>
    api(baseUrl, path, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  return { email, userId: body.data.user.id, token, call };
}

const json = (body) => JSON.stringify(body);

test('GET /me returns the whole profile in one call', async () => {
  const { call } = await signUp();
  const { status, body } = await call('/v1/me');

  assert.equal(status, 200);
  assert.deepEqual(body.data.printers, []);
  assert.deepEqual(body.data.materials, []);
  assert.deepEqual(body.data.interests, []);
  assert.equal(body.data.stats.questions, 0, 'the counters row exists from the moment the account does');
  assert.equal(body.data.onboarding.step, 'role');
});

test('onboarding progress survives, which is the point of moving it off the device', async () => {
  const { call } = await signUp();

  await call('/v1/me/onboarding/step', { method: 'PUT', body: json({ step: 'printers' }) });
  const { body } = await call('/v1/me');
  assert.equal(body.data.onboarding.step, 'printers');
  assert.equal(body.data.onboarding.completed, false);
});

test('completing onboarding is checked, not taken on trust', async () => {
  const { call } = await signUp();

  const tooEarly = await call('/v1/me/onboarding/complete', { method: 'POST' });
  assert.equal(tooEarly.status, 422);
  const fields = tooEarly.body.error.details.map((d) => d.field);
  assert.ok(fields.includes('userType'));
  assert.ok(fields.includes('experience'));

  await call('/v1/me', { method: 'PATCH', body: json({ userType: 'owner', experience: 'beginner' }) });

  const stillMissingPrinters = await call('/v1/me/onboarding/complete', { method: 'POST' });
  assert.equal(stillMissingPrinters.status, 422);
  assert.equal(stillMissingPrinters.body.error.details[0].field, 'printers', 'an owner must list a machine');

  await call('/v1/me/printers', { method: 'POST', body: json({ printerId: 'bambu-lab-a1' }) });

  const done = await call('/v1/me/onboarding/complete', { method: 'POST' });
  assert.equal(done.status, 200);
  assert.equal(done.body.data.completed, true);
});

test('an explorer finishes setup without owning a machine', async () => {
  const { call } = await signUp();
  await call('/v1/me', { method: 'PATCH', body: json({ userType: 'explorer', experience: 'beginner' }) });

  const done = await call('/v1/me/onboarding/complete', { method: 'POST' });
  assert.equal(done.status, 200, 'the Role screen offers explorer precisely so this works');
});

test('the same model added twice is two rows, because the nozzles differ', async () => {
  const { call } = await signUp();

  await call('/v1/me/printers', { method: 'POST', body: json({ printerId: 'bambu-lab-a1', nozzleMm: 0.4 }) });
  const { body } = await call('/v1/me/printers', { method: 'POST', body: json({ printerId: 'bambu-lab-a1', nozzleMm: 0.6 }) });

  assert.equal(body.data.length, 2);
  assert.deepEqual(body.data.map((p) => p.nozzleMm).sort(), [0.4, 0.6]);
  assert.notEqual(body.data[0].id, body.data[1].id, 'server-assigned ids, not printerId#index');
});

test('a PATCH changes only what it sends', async () => {
  const { call } = await signUp();
  await call('/v1/me', { method: 'PATCH', body: json({ bio: 'Prints functional parts.', location: 'Ahmedabad' }) });
  const { body } = await call('/v1/me', { method: 'PATCH', body: json({ location: 'Surat' }) });

  assert.equal(body.data.location, 'Surat');
  assert.equal(body.data.bio, 'Prints functional parts.', 'the bio survived a PATCH that did not mention it');
});

test('an empty PATCH is rejected rather than silently succeeding', async () => {
  const { call } = await signUp();
  const { status } = await call('/v1/me', { method: 'PATCH', body: json({}) });
  assert.equal(status, 422);
});

test('a taken username is a 409, not a constraint error', async () => {
  const first = await signUp();
  await first.call('/v1/me', { method: 'PATCH', body: json({ username: 'nozzlewrangler' }) });

  const second = await signUp();
  const { status, body } = await second.call('/v1/me', { method: 'PATCH', body: json({ username: 'nozzlewrangler' }) });
  assert.equal(status, 409);
  assert.equal(body.error.code, 'USERNAME_TAKEN');
});

test('selling your last resin machine drops the resin filaments with it', async () => {
  const { call } = await signUp();

  const added = await call('/v1/me/printers', { method: 'POST', body: json({ printerId: 'elegoo-mars-3' }) });
  const resinRow = added.body.data[0];
  assert.equal(resinRow.tech, 'RESIN', 'fixture sanity: this is a resin machine');

  await call('/v1/me/materials', { method: 'PUT', body: json({ materialIds: ['resin-std'] }) });
  const before_ = await call('/v1/me/materials');
  assert.equal(before_.body.data.length, 1);

  await call(`/v1/me/printers/${resinRow.id}`, { method: 'DELETE' });

  const after_ = await call('/v1/me/materials');
  assert.deepEqual(after_.body.data, [], 'otherwise Home keeps suggesting resin fixes to someone with no resin printer');
});

test('an unknown material id is named in the error', async () => {
  const { call } = await signUp();
  const { status, body } = await call('/v1/me/materials', {
    method: 'PUT',
    body: json({ materialIds: ['pla', 'unobtainium'] }),
  });
  assert.equal(status, 422);
  assert.match(body.error.details[0].message, /unobtainium/);
});

test('a public profile never carries contact details', async () => {
  const { userId, call } = await signUp();
  await call('/v1/me', { method: 'PATCH', body: json({ mobile: '+91 98250 12345' }) });

  const { status, body } = await api(baseUrl, `/v1/users/${userId}`);
  assert.equal(status, 200);
  assert.equal(body.data.email, undefined);
  assert.equal(body.data.mobile, undefined);
  assert.equal(body.data.onboarding, undefined);
  assert.equal(body.data.viewer.isSelf, false);
});

test('deleting an account anonymises it, signs it out and frees the email', async () => {
  const { email, call, token } = await signUp();

  const deleted = await call('/v1/me', { method: 'DELETE' });
  assert.equal(deleted.status, 204);

  const afterDelete = await api(baseUrl, '/v1/me', { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(afterDelete.status, 401, 'every device loses access in the same transaction');

  const reuse = await api(baseUrl, '/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, displayName: 'Someone Else' }),
  });
  assert.equal(reuse.status, 201, 'the address is released so the person can come back');
});

test('another account cannot touch my machines', async () => {
  const mine = await signUp();
  const theirs = await signUp();

  const added = await mine.call('/v1/me/printers', { method: 'POST', body: json({ printerId: 'bambu-lab-a1' }) });
  const rowId = added.body.data[0].id;

  const attempt = await theirs.call(`/v1/me/printers/${rowId}`, { method: 'DELETE' });
  assert.equal(attempt.status, 404, 'scoped by user_id, so another account sees nothing to delete');
});
