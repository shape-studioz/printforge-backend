/**
 * Trust and safety: reports, the queue, blocking and suspension.
 *
 * The rules worth holding down are the ones about who can see and do what. A reporter
 * learns nothing about the account they reported. A moderator cannot suspend a peer. A
 * block hides people in both directions and takes the follow with it. And a suspended
 * account is signed out, not merely refused next time.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, stopTestServer, api } from '../helpers/app.js';
import { testEmail, cleanupTestUsers, setRole, sessionCount } from '../helpers/db.js';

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

async function signUp(displayName = 'Safety Tester', role = null) {
  const email = testEmail();
  const { body } = await api(baseUrl, '/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: json({ email, password: PASSWORD, displayName }),
  });
  const token = body.data.tokens.accessToken;
  const userId = body.data.user.id;
  if (role) await setRole(userId, role);

  const call = (path, options = {}) =>
    api(baseUrl, path, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  return { userId, token, email, call };
}

async function post(call, title = 'Buy cheap filament at my site!!!') {
  const { body } = await call('/v1/posts', {
    method: 'POST',
    body: json({ type: 'showcase', title, body: 'Click here for a totally real discount.' }),
  });
  return body.data;
}

test('a report reaches the queue and tells the reporter nothing about the account', async () => {
  const author = await signUp('Spammer');
  const reader = await signUp('Annoyed Reader');
  const spam = await post(author.call);

  const { status, body } = await reader.call('/v1/reports', {
    method: 'POST',
    body: json({ targetType: 'post', targetId: spam.id, reason: 'spam', details: 'Third one today.' }),
  });

  assert.equal(status, 201);
  assert.equal(body.data.status, 'open');
  assert.equal(body.data.handled, false);
  assert.equal(body.data.resolution, undefined, 'the reporter is not shown the outcome');
  assert.equal(body.data.targetOwner, undefined, 'nor who they reported');
});

test('reporting the same thing twice returns the first report, not an error', async () => {
  const author = await signUp('Repeat Offender');
  const reader = await signUp('Persistent Reader');
  const spam = await post(author.call);

  const body = json({ targetType: 'post', targetId: spam.id, reason: 'spam' });
  const first = await reader.call('/v1/reports', { method: 'POST', body });
  const second = await reader.call('/v1/reports', { method: 'POST', body });

  assert.equal(second.status, 201);
  assert.equal(second.body.data.id, first.body.data.id);
});

test('you cannot report your own post', async () => {
  const author = await signUp('Self Reporter');
  const mine = await post(author.call);

  const { status, body } = await author.call('/v1/reports', {
    method: 'POST',
    body: json({ targetType: 'post', targetId: mine.id, reason: 'spam' }),
  });

  assert.equal(status, 403);
  assert.equal(body.error.code, 'REPORT_SELF');
});

test('the queue is for moderators only', async () => {
  const nobody = await signUp('Ordinary Person');
  const { status, body } = await nobody.call('/v1/admin/reports');

  assert.equal(status, 403);
  assert.equal(body.error.code, 'INSUFFICIENT_ROLE');
});

test('urgent reports come first, however recent', async () => {
  const author = await signUp('Target');
  const calm = await signUp('Calm Reporter');
  const alarmed = await signUp('Alarmed Reporter');
  const mod = await signUp('Moderator', 'moderator');

  const dull = await post(author.call, 'A cross-post');
  const bad = await post(author.call, 'Something much worse');

  await calm.call('/v1/reports', {
    method: 'POST',
    body: json({ targetType: 'post', targetId: dull.id, reason: 'off_topic' }),
  });
  await alarmed.call('/v1/reports', {
    method: 'POST',
    body: json({ targetType: 'post', targetId: bad.id, reason: 'harassment' }),
  });

  const { body } = await mod.call('/v1/admin/reports?status=open');
  assert.equal(body.data[0].reason, 'harassment', 'the newer urgent report jumps the older dull one');
  assert.equal(body.data[0].urgent, true);
});

test('resolving a report removes the content and tells its author', async () => {
  const author = await signUp('Removed Author');
  const reader = await signUp('Reporter');
  const mod = await signUp('Moderator Two', 'moderator');
  const spam = await post(author.call);

  const filed = await reader.call('/v1/reports', {
    method: 'POST',
    body: json({ targetType: 'post', targetId: spam.id, reason: 'spam' }),
  });

  const { status, body } = await mod.call(`/v1/admin/reports/${filed.body.data.id}/resolve`, {
    method: 'POST',
    body: json({ resolution: 'content_removed', note: 'Affiliate spam.' }),
  });

  assert.equal(status, 200);
  assert.equal(body.data.status, 'resolved');
  assert.equal(body.data.resolution, 'content_removed');

  const gone = await author.call(`/v1/posts/${spam.id}`);
  assert.equal(gone.status, 404, 'the post is down');

  const notices = await author.call('/v1/notifications');
  assert.ok(
    notices.body.data.some((n) => n.type === 'moderation.action'),
    'the author is told, rather than left guessing',
  );
});

test('a report cannot be closed twice', async () => {
  const author = await signUp('Author Three');
  const reader = await signUp('Reporter Three');
  const mod = await signUp('Moderator Three', 'moderator');
  const spam = await post(author.call);

  const filed = await reader.call('/v1/reports', {
    method: 'POST',
    body: json({ targetType: 'post', targetId: spam.id, reason: 'spam' }),
  });
  const path = `/v1/admin/reports/${filed.body.data.id}/resolve`;

  await mod.call(path, { method: 'POST', body: json({ resolution: 'no_action' }) });
  const again = await mod.call(path, { method: 'POST', body: json({ resolution: 'content_removed' }) });

  assert.equal(again.status, 400);
  assert.equal(again.body.error.code, 'REPORT_CLOSED');
});

test('a takedown can be undone; an author\'s own delete cannot', async () => {
  const author = await signUp('Author Four');
  const reader = await signUp('Reporter Four');
  const mod = await signUp('Moderator Four', 'moderator');

  const removed = await post(author.call, 'Wrongly removed');
  const filed = await reader.call('/v1/reports', {
    method: 'POST',
    body: json({ targetType: 'post', targetId: removed.id, reason: 'spam' }),
  });
  await mod.call(`/v1/admin/reports/${filed.body.data.id}/resolve`, {
    method: 'POST',
    body: json({ resolution: 'content_removed' }),
  });

  const restored = await mod.call('/v1/admin/content/restore', {
    method: 'POST',
    body: json({ targetType: 'post', targetId: removed.id }),
  });
  assert.equal(restored.status, 200);
  assert.equal((await author.call(`/v1/posts/${removed.id}`)).status, 200);

  const mine = await post(author.call, 'Deleted on purpose');
  await author.call(`/v1/posts/${mine.id}`, { method: 'DELETE' });
  const sneaky = await mod.call('/v1/admin/content/restore', {
    method: 'POST',
    body: json({ targetType: 'post', targetId: mine.id }),
  });
  assert.equal(sneaky.status, 404, 'what someone chose to delete stays deleted');
});

test('suspension signs every session out and shuts the door', async () => {
  const offender = await signUp('Offender');
  const admin = await signUp('Admin', 'admin');

  assert.ok((await sessionCount(offender.userId)) > 0);

  const { status, body } = await admin.call(`/v1/admin/users/${offender.userId}/suspend`, {
    method: 'POST',
    body: json({ reason: 'Repeated harassment', days: 7 }),
  });

  assert.equal(status, 200);
  assert.equal(body.data.status, 'suspended');
  assert.ok(body.data.suspendedUntil, 'a timed ban ends by itself');
  assert.equal(await sessionCount(offender.userId), 0);

  // The token dies with the session, so the old one is 401 rather than 403: the
  // account is never consulted, because there is no session left to consult it for.
  const locked = await offender.call('/v1/me');
  assert.equal(locked.status, 401);
  assert.equal(locked.body.error.code, 'SESSION_REVOKED');

  // Signing in again is where the person is told why.
  const retry = await api(baseUrl, '/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: json({ email: offender.email, password: PASSWORD }),
  });
  assert.equal(retry.status, 403);
  assert.equal(retry.body.error.code, 'ACCOUNT_SUSPENDED');
});

test('a moderator cannot suspend another moderator, an admin can', async () => {
  const one = await signUp('Mod One', 'moderator');
  const two = await signUp('Mod Two', 'moderator');
  const admin = await signUp('Admin Two', 'admin');

  const peer = await one.call(`/v1/admin/users/${two.userId}/suspend`, {
    method: 'POST',
    body: json({ reason: 'Disagreement', days: 1 }),
  });
  assert.equal(peer.status, 403);
  assert.equal(peer.body.error.code, 'SUSPEND_STAFF');

  const boss = await admin.call(`/v1/admin/users/${two.userId}/suspend`, {
    method: 'POST',
    body: json({ reason: 'Compromised account', days: 1 }),
  });
  assert.equal(boss.status, 200);
});

test('unsuspending puts the account back', async () => {
  const offender = await signUp('Second Chance');
  const admin = await signUp('Admin Three', 'admin');

  await admin.call(`/v1/admin/users/${offender.userId}/suspend`, {
    method: 'POST',
    body: json({ reason: 'Spam', days: 3 }),
  });
  const { status, body } = await admin.call(`/v1/admin/users/${offender.userId}/unsuspend`, {
    method: 'POST',
  });

  assert.equal(status, 200);
  assert.equal(body.data.status, 'active');
  assert.equal(body.data.suspendedUntil, null);
});

test('blocking hides both ways and takes the follow with it', async () => {
  const me = await signUp('Blocker');
  const them = await signUp('Blocked');

  await them.call(`/v1/users/${me.userId}/follow`, { method: 'PUT', body: json({ following: true }) });
  await me.call(`/v1/users/${them.userId}/follow`, { method: 'PUT', body: json({ following: true }) });

  const { status } = await me.call(`/v1/users/${them.userId}/block`, {
    method: 'PUT',
    body: json({ blocked: true, reason: 'Abusive replies' }),
  });
  assert.equal(status, 200);

  const followers = await me.call(`/v1/users/${me.userId}/followers`);
  assert.ok(
    !followers.body.data.some((u) => u.id === them.userId),
    'the follow goes too, or the block leaks through the follower list',
  );

  const blocked = await me.call('/v1/me/blocks');
  assert.deepEqual(blocked.body.data.map((b) => b.user.id), [them.userId]);
});

test('unblocking takes them off the list', async () => {
  const me = await signUp('Forgiver');
  const them = await signUp('Forgiven');

  await me.call(`/v1/users/${them.userId}/block`, { method: 'PUT', body: json({ blocked: true }) });
  const { status } = await me.call(`/v1/users/${them.userId}/block`, {
    method: 'PUT',
    body: json({ blocked: false }),
  });

  assert.equal(status, 200);
  const blocked = await me.call('/v1/me/blocks');
  assert.equal(blocked.body.data.length, 0);
});

test('you cannot block yourself', async () => {
  const me = await signUp('Lonely');
  const { status, body } = await me.call(`/v1/users/${me.userId}/block`, {
    method: 'PUT',
    body: json({ blocked: true }),
  });

  assert.equal(status, 400);
  assert.equal(body.error.code, 'BLOCK_SELF');
});

test('the audit trail is admin-only', async () => {
  const mod = await signUp('Moderator Five', 'moderator');
  const admin = await signUp('Admin Four', 'admin');

  assert.equal((await mod.call('/v1/admin/audit-logs')).status, 403);

  const { status, body } = await admin.call('/v1/admin/audit-logs?limit=5');
  assert.equal(status, 200);
  assert.ok(Array.isArray(body.data));
});
