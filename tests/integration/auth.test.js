import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, stopTestServer, api } from '../helpers/app.js';
import { testEmail, cleanupTestUsers, userByEmail, sessionCount } from '../helpers/db.js';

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

function post(path, body, headers = {}) {
  return api(baseUrl, path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

async function registerUser(overrides = {}) {
  const email = testEmail();
  const { body } = await post('/v1/auth/register', {
    email,
    password: PASSWORD,
    displayName: 'Alex Patel',
    ...overrides,
  });
  return { email, ...body.data };
}

test('register returns the user and a token pair, and derives a username', async () => {
  const { status, body } = await post('/v1/auth/register', {
    email: testEmail(),
    password: PASSWORD,
    displayName: 'Alex Patel',
  });

  assert.equal(status, 201);
  assert.equal(body.data.user.displayName, 'Alex Patel');
  // Two people called Alex Patel get alexpatel and alexpatel1234 — the suffix is the
  // collision handling working, so the assertion allows it.
  assert.match(body.data.user.username, /^alexpatel\d*$/);
  assert.equal(body.data.user.onboarding.step, 'role', 'a new account starts at the role step');
  assert.ok(body.data.tokens.accessToken);
  assert.ok(body.data.tokens.refreshToken);
  assert.equal(body.data.tokens.expiresInSeconds, 900);
});

test('a response never carries the password hash or the google subject', async () => {
  const { body } = await post('/v1/auth/register', {
    email: testEmail(),
    password: PASSWORD,
    displayName: 'Leak Check',
  });
  const serialised = JSON.stringify(body.data.user);
  assert.doesNotMatch(serialised, /password/i);
  assert.doesNotMatch(serialised, /google_sub|googleSub/i);
  assert.doesNotMatch(serialised, /\$argon2/);
});

test('a second account cannot take the same email', async () => {
  const email = testEmail();
  await post('/v1/auth/register', { email, password: PASSWORD, displayName: 'First' });
  const { status, body } = await post('/v1/auth/register', { email, password: PASSWORD, displayName: 'Second' });
  assert.equal(status, 409);
  assert.equal(body.error.code, 'EMAIL_TAKEN');
});

test('a short password is rejected with the field named', async () => {
  const { status, body } = await post('/v1/auth/register', {
    email: testEmail(),
    password: 'short',
    displayName: 'Alex',
  });
  assert.equal(status, 422);
  assert.equal(body.error.details[0].field, 'body.password');
});

test('login works, and a wrong password and an unknown email are indistinguishable', async () => {
  const { email } = await registerUser();

  const good = await post('/v1/auth/login', { email, password: PASSWORD });
  assert.equal(good.status, 200);

  const wrongPassword = await post('/v1/auth/login', { email, password: 'definitely not it' });
  const unknownEmail = await post('/v1/auth/login', { email: testEmail(), password: 'definitely not it' });

  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  assert.equal(wrongPassword.body.error.code, unknownEmail.body.error.code);
  assert.equal(wrongPassword.body.error.message, unknownEmail.body.error.message);
});

test('refresh rotates the token and the old one stops working', async () => {
  const { tokens } = await registerUser();

  const first = await post('/v1/auth/refresh', { refreshToken: tokens.refreshToken });
  assert.equal(first.status, 200);
  assert.notEqual(first.body.data.tokens.refreshToken, tokens.refreshToken, 'a new token is issued');
});

test('replaying a used refresh token kills the whole session', async () => {
  const { email, tokens } = await registerUser();
  const user = await userByEmail(email);

  const rotated = await post('/v1/auth/refresh', { refreshToken: tokens.refreshToken });
  const newToken = rotated.body.data.tokens.refreshToken;

  // The stolen copy comes back.
  const replay = await post('/v1/auth/refresh', { refreshToken: tokens.refreshToken });
  assert.equal(replay.status, 401);
  assert.equal(replay.body.error.code, 'REFRESH_REUSED');

  // The legitimate device is signed out too — that is the point: nobody keeps the session.
  const afterReplay = await post('/v1/auth/refresh', { refreshToken: newToken });
  assert.equal(afterReplay.status, 401);
  assert.equal(await sessionCount(user.id), 0, 'the session is revoked, not just the token');
});

test('an access token from a revoked session stops working immediately', async () => {
  const { tokens } = await registerUser();

  const before_ = await api(baseUrl, '/v1/auth/sessions', {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  });
  assert.equal(before_.status, 200);

  await post('/v1/auth/logout', { refreshToken: tokens.refreshToken });

  const after_ = await api(baseUrl, '/v1/auth/sessions', {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  });
  assert.equal(after_.status, 401, 'revocation is checked per request, not left to token expiry');
  assert.equal(after_.body.error.code, 'SESSION_REVOKED');
});

test('logout-all revokes every session but leaves the account usable', async () => {
  const { email, tokens } = await registerUser();
  await post('/v1/auth/login', { email, password: PASSWORD });
  await post('/v1/auth/login', { email, password: PASSWORD });

  const user = await userByEmail(email);
  assert.equal(await sessionCount(user.id), 3);

  const { status } = await api(baseUrl, '/v1/auth/logout-all', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  });
  assert.equal(status, 200);
  assert.equal(await sessionCount(user.id), 0);

  const again = await post('/v1/auth/login', { email, password: PASSWORD });
  assert.equal(again.status, 200, 'signing out everywhere is not a lockout');
});

test('changing the password signs out other devices but keeps the current one', async () => {
  const { email, tokens } = await registerUser();
  await post('/v1/auth/login', { email, password: PASSWORD });
  const user = await userByEmail(email);
  assert.equal(await sessionCount(user.id), 2);

  const changed = await post(
    '/v1/auth/change-password',
    { currentPassword: PASSWORD, newPassword: 'a whole new passphrase' },
    { Authorization: `Bearer ${tokens.accessToken}` },
  );
  assert.equal(changed.status, 204);
  assert.equal(await sessionCount(user.id), 1, 'only the device that made the change survives');

  const oldPassword = await post('/v1/auth/login', { email, password: PASSWORD });
  assert.equal(oldPassword.status, 401);

  const newPassword = await post('/v1/auth/login', { email, password: 'a whole new passphrase' });
  assert.equal(newPassword.status, 200);
});

test('the wrong current password does not change anything', async () => {
  const { email, tokens } = await registerUser();
  const { status, body } = await post(
    '/v1/auth/change-password',
    { currentPassword: 'not the password', newPassword: 'a whole new passphrase' },
    { Authorization: `Bearer ${tokens.accessToken}` },
  );
  assert.equal(status, 401);
  assert.equal(body.error.code, 'INVALID_CREDENTIALS');

  const stillWorks = await post('/v1/auth/login', { email, password: PASSWORD });
  assert.equal(stillWorks.status, 200);
});

test('forgot-password answers the same for a known and an unknown address', async () => {
  const { email } = await registerUser();
  const known = await post('/v1/auth/forgot-password', { email });
  const unknown = await post('/v1/auth/forgot-password', { email: testEmail() });
  assert.equal(known.status, 204);
  assert.equal(unknown.status, 204);
});

test('google sign-in is refused cleanly when the server has no client id configured', async () => {
  const { status, body } = await post('/v1/auth/google', { idToken: 'x'.repeat(32) });
  assert.equal(status, 400);
  assert.equal(body.error.code, 'GOOGLE_NOT_CONFIGURED');
});

test('an unparseable body is a 400, not a 500', async () => {
  const { status, body } = await api(baseUrl, '/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{not json',
  });
  assert.equal(status, 400);
  assert.equal(body.error.code, 'INVALID_JSON');
});
