/**
 * Notifications: who hears about what, and how it collapses.
 *
 * Push is not configured in tests, so the console adapter runs and nothing is sent —
 * which is exactly the path production takes when a person has no devices registered.
 * What is worth asserting is the product's judgement: no self-notifications, a burst
 * folded into one line, a muted type written nowhere.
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

async function signUp(displayName = 'Notify Tester') {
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

async function ask(call, title = 'Why does my first layer lift on one side?') {
  const { body } = await call('/v1/posts', {
    method: 'POST',
    body: json({ type: 'question', title, body: 'Levelled twice, cleaned the sheet, still lifting.' }),
  });
  return body.data;
}

test('answering someone notifies them, in their words', async () => {
  const asker = await signUp('Asker');
  const helper = await signUp('Helper Singh');
  const post = await ask(asker.call);

  await helper.call(`/v1/posts/${post.id}/answers`, {
    method: 'POST',
    body: json({ body: 'Raise the bed to 70 and slow the first layer right down.' }),
  });

  const feed = await asker.call('/v1/notifications');
  assert.equal(feed.status, 200);
  assert.equal(feed.body.data.length, 1);

  const item = feed.body.data[0];
  assert.equal(item.type, 'answer.received');
  assert.equal(item.title, 'New answer');
  assert.match(item.body, /^Helper Singh answered your question/);
  assert.equal(item.actor.id, helper.userId);
  assert.equal(item.entityId, post.id);
  assert.equal(item.read, false);
  assert.equal(item.bucket, 'today');

  const badge = await asker.call('/v1/notifications/unread-count');
  assert.equal(badge.body.data.unread, 1);
});

test('nobody is notified about their own doing', async () => {
  const author = await signUp('Author');
  const post = await ask(author.call);

  await author.call(`/v1/posts/${post.id}/like`, { method: 'PUT', body: json({ liked: true }) });
  await author.call(`/v1/posts/${post.id}/comments`, { method: 'POST', body: json({ body: 'Replying to myself.' }) });

  const feed = await author.call('/v1/notifications');
  assert.equal(feed.body.data.length, 0, 'an app that buzzes at you for liking your own post');
});

test('a burst of likes is one line, not fifty', async () => {
  const author = await signUp('Author');
  const post = await ask(author.call, 'A showcase piece people will like a lot');

  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const carol = await signUp('Carol');

  for (const person of [alice, bob, carol]) {
    await person.call(`/v1/posts/${post.id}/like`, { method: 'PUT', body: json({ liked: true }) });
  }

  const feed = await author.call('/v1/notifications');
  assert.equal(feed.body.data.length, 1, 'three likes, one interruption');
  assert.equal(feed.body.data[0].actorCount, 3);
  assert.match(feed.body.data[0].body, /and 2 others liked your post/);
});

test('un-liking is not news, and a double tap does not buzz twice', async () => {
  const author = await signUp('Author');
  const liker = await signUp('Liker');
  const post = await ask(author.call);

  await liker.call(`/v1/posts/${post.id}/like`, { method: 'PUT', body: json({ liked: true }) });
  await liker.call(`/v1/posts/${post.id}/like`, { method: 'PUT', body: json({ liked: true }) });
  await liker.call(`/v1/posts/${post.id}/like`, { method: 'PUT', body: json({ liked: false }) });

  const feed = await author.call('/v1/notifications');
  assert.equal(feed.body.data.length, 1);
  assert.equal(feed.body.data[0].actorCount, 1);
});

test('a muted type is not written at all', async () => {
  const author = await signUp('Author');
  const follower = await signUp('Follower');

  const muted = await author.call('/v1/notifications/preferences', {
    method: 'PUT',
    body: json({ type: 'user.followed', inApp: false, push: false }),
  });
  assert.equal(muted.status, 200);
  assert.equal(muted.body.data.inApp, false);

  await follower.call(`/v1/users/${author.userId}/follow`, { method: 'PUT', body: json({ following: true }) });

  const feed = await author.call('/v1/notifications');
  assert.equal(feed.body.data.length, 0);

  // Everything else still arrives.
  const post = await ask(author.call);
  await follower.call(`/v1/posts/${post.id}/comments`, { method: 'POST', body: json({ body: 'Nice one.' }) });
  const after = await author.call('/v1/notifications');
  assert.equal(after.body.data.length, 1);
  assert.equal(after.body.data[0].type, 'comment.received');
});

test('preferences start on, and only what you change is stored', async () => {
  const { call } = await signUp();

  const all = await call('/v1/notifications/preferences');
  assert.equal(all.status, 200);
  assert.ok(all.body.data.length >= 10);
  assert.ok(all.body.data.every((p) => p.inApp && p.push), 'everything is on until you turn it off');
});

test('marking read, by id and all at once', async () => {
  const author = await signUp('Author');
  const other = await signUp('Other');
  const post = await ask(author.call);

  await other.call(`/v1/posts/${post.id}/answers`, {
    method: 'POST',
    body: json({ body: 'An answer, which is a notification.' }),
  });
  await other.call(`/v1/users/${author.userId}/follow`, { method: 'PUT', body: json({ following: true }) });

  const feed = await author.call('/v1/notifications');
  assert.equal(feed.body.data.length, 2);

  const one = await author.call('/v1/notifications/read', {
    method: 'POST',
    body: json({ ids: [feed.body.data[0].id] }),
  });
  assert.equal(one.body.data.marked, 1);
  assert.equal(one.body.data.unread, 1);

  const unreadOnly = await author.call('/v1/notifications?unreadOnly=true');
  assert.equal(unreadOnly.body.data.length, 1);

  const rest = await author.call('/v1/notifications/read', { method: 'POST', body: json({ all: true }) });
  assert.equal(rest.body.data.unread, 0);

  // Somebody else's notification cannot be marked read by id.
  const theirs = await other.call('/v1/notifications/read', {
    method: 'POST',
    body: json({ ids: [feed.body.data[0].id] }),
  });
  assert.equal(theirs.body.data.marked, 0);
});

test('a read line is not reopened by a later like', async () => {
  const author = await signUp('Author');
  const post = await ask(author.call, 'Another post that collects likes over time');
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');

  await alice.call(`/v1/posts/${post.id}/like`, { method: 'PUT', body: json({ liked: true }) });
  await author.call('/v1/notifications/read', { method: 'POST', body: json({ all: true }) });

  await bob.call(`/v1/posts/${post.id}/like`, { method: 'PUT', body: json({ liked: true }) });

  const feed = await author.call('/v1/notifications');
  assert.equal(feed.body.data.length, 2, 'the dealt-with line stays dealt with');
  assert.equal(feed.body.data[0].actorCount, 1);
});

test('a device registers, moves between accounts, and unregisters', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const token = `fcm-token-${Date.now()}-abcdefghij`;

  const registered = await alice.call('/v1/notifications/devices', {
    method: 'POST',
    body: json({ token, platform: 'android', appVersion: '1.0.0' }),
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.body.data.token, token);

  // The same phone, signed into another account: the row moves rather than doubling,
  // so Alice stops getting Bob's notifications on a device she no longer holds.
  const moved = await bob.call('/v1/notifications/devices', {
    method: 'POST',
    body: json({ token, platform: 'android' }),
  });
  assert.equal(moved.status, 201);

  const gone = await alice.call(`/v1/notifications/devices/${token}`, { method: 'DELETE' });
  assert.equal(gone.status, 204, "deleting a token you no longer own is a no-op, not an error");

  const removed = await bob.call(`/v1/notifications/devices/${token}`, { method: 'DELETE' });
  assert.equal(removed.status, 204);
});

test('the marketplace tells both sides what happened', async () => {
  const requester = await signUp('Requester');
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');

  const request = await requester.call('/v1/print-requests', {
    method: 'POST',
    body: json({ title: 'A gear that needs printing', budgetMax: 40 }),
  });
  const requestId = request.body.data.id;

  const aliceOffer = await alice.call(`/v1/print-requests/${requestId}/offers`, {
    method: 'POST',
    body: json({ price: 30 }),
  });
  await bob.call(`/v1/print-requests/${requestId}/offers`, { method: 'POST', body: json({ price: 25 }) });

  const forRequester = await requester.call('/v1/notifications');
  assert.equal(forRequester.body.data.filter((n) => n.type === 'offer.received').length, 2);

  await requester.call(`/v1/print-requests/offers/${aliceOffer.body.data.id}/accept`, { method: 'POST' });

  const forAlice = await alice.call('/v1/notifications');
  assert.equal(forAlice.body.data[0].type, 'offer.accepted');

  const forBob = await bob.call('/v1/notifications');
  assert.equal(forBob.body.data[0].type, 'offer.declined', 'nobody is left wondering');
});

test('a message buzzes but does not add a second feed to clear', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');

  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  await alice.call(`/v1/conversations/${opened.data.id}/messages`, {
    method: 'POST',
    body: json({ body: 'The gear is printed.' }),
  });

  const feed = await bob.call('/v1/notifications');
  assert.equal(feed.body.data.length, 0, 'the conversation list is already that feed');

  const inbox = await bob.call('/v1/conversations');
  assert.equal(inbox.body.data[0].counts.unread, 1);
});
