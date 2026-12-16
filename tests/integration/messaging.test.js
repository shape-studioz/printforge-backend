/**
 * Conversations and messages, over HTTP.
 *
 * The socket layer is deliberately not started here: every emit is a no-op until a
 * server is attached, which is the contract the realtime port promises. What is worth
 * testing is the part that must survive a dropped connection — deduplication, unread
 * counts, read markers that only move forward — and all of that is in the database.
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

async function signUp(displayName = 'Message Tester') {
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
        ...options.headers,
      },
    });
  return { userId: body.data.user.id, token, call };
}

test('messaging the same person twice opens the same thread', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');

  const first = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  assert.equal(first.status, 201);
  assert.equal(first.body.data.type, 'direct');

  const again = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  assert.equal(again.body.data.id, first.body.data.id, 'one thread per pair, ever');

  // And from the other side, which is the half that usually creates a second one.
  const fromBob = await bob.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [alice.userId] }),
  });
  assert.equal(fromBob.body.data.id, first.body.data.id);
});

test('a direct conversation is named after the other person', async () => {
  const alice = await signUp('Alice Khan');
  const bob = await signUp('Bob Mehta');

  await alice.call('/v1/conversations', { method: 'POST', body: json({ participantIds: [bob.userId] }) });

  const inboxForBob = await bob.call('/v1/conversations');
  assert.equal(inboxForBob.body.data[0].title, 'Alice Khan');

  const inboxForAlice = await alice.call('/v1/conversations');
  assert.equal(inboxForAlice.body.data[0].title, 'Bob Mehta');
});

test('a message is delivered, counted, and unread for everyone but its sender', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  const conversationId = opened.data.id;

  const sent = await alice.call(`/v1/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: json({ body: 'Did the bracket print come out?' }),
  });
  assert.equal(sent.status, 201);
  assert.equal(sent.body.data.body, 'Did the bracket print come out?');
  assert.equal(sent.body.data.viewer.isMine, true);

  const hers = await alice.call('/v1/conversations');
  assert.equal(hers.body.data[0].counts.unread, 0, 'your own message is not unread to you');

  const his = await bob.call('/v1/conversations');
  assert.equal(his.body.data[0].counts.unread, 1);
  assert.equal(his.body.data[0].lastMessage.body, 'Did the bracket print come out?');

  const badge = await bob.call('/v1/conversations/unread');
  assert.equal(badge.body.data.unread, 1);
});

test('a retried send does not send twice', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  const conversationId = opened.data.id;
  const clientMessageId = 'local-42';

  const first = await alice.call(`/v1/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: json({ body: 'Sent once, over a bad connection.', clientMessageId }),
  });
  const retry = await alice.call(`/v1/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: json({ body: 'Sent once, over a bad connection.', clientMessageId }),
  });

  assert.equal(retry.body.data.id, first.body.data.id, 'the same bubble comes back');

  const history = await alice.call(`/v1/conversations/${conversationId}/messages`);
  assert.equal(history.body.data.length, 1);
});

test('reading moves the marker forward and never backward', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  const conversationId = opened.data.id;

  const first = await alice.call(`/v1/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: json({ body: 'One.' }),
  });
  await alice.call(`/v1/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: json({ body: 'Two.' }),
  });

  const read = await bob.call(`/v1/conversations/${conversationId}/read`, {
    method: 'POST',
    body: json({}),
  });
  assert.equal(read.status, 200);

  const after = await bob.call('/v1/conversations');
  assert.equal(after.body.data[0].counts.unread, 0);

  // A receipt for an older message, arriving late, must not un-read what was seen.
  await bob.call(`/v1/conversations/${conversationId}/read`, {
    method: 'POST',
    body: json({ upToMessageId: first.body.data.id }),
  });
  const stillRead = await bob.call('/v1/conversations');
  assert.equal(stillRead.body.data[0].counts.unread, 0, 'a late receipt does not make it bold again');
});

test('history comes back newest first and pages backwards', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  const conversationId = opened.data.id;

  for (let i = 1; i <= 5; i += 1) {
    await alice.call(`/v1/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: json({ body: `Message ${i}` }),
    });
  }

  const firstPage = await bob.call(`/v1/conversations/${conversationId}/messages?limit=2`);
  assert.equal(firstPage.body.data.length, 2);
  assert.equal(firstPage.body.data[0].body, 'Message 5', 'a chat opens at the bottom');
  assert.ok(firstPage.body.meta.nextCursor);

  const second = await bob.call(
    `/v1/conversations/${conversationId}/messages?limit=2&cursor=${encodeURIComponent(firstPage.body.meta.nextCursor)}`,
  );
  assert.deepEqual(
    second.body.data.map((m) => m.body),
    ['Message 3', 'Message 2'],
    'no repeats, no gaps',
  );
});

test('a stranger gets 404, not 403 — the thread does not admit it exists', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const stranger = await signUp('Stranger');
  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  const conversationId = opened.data.id;

  const peek = await stranger.call(`/v1/conversations/${conversationId}`);
  assert.equal(peek.status, 404);

  const read = await stranger.call(`/v1/conversations/${conversationId}/messages`);
  assert.equal(read.status, 404);

  const butt = await stranger.call(`/v1/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: json({ body: 'Letting myself in.' }),
  });
  assert.equal(butt.status, 404);
});

test('only the sender takes a message back, and it leaves a tombstone', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  const conversationId = opened.data.id;

  const sent = await alice.call(`/v1/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: json({ body: 'Something I regret.' }),
  });

  const theirs = await bob.call(`/v1/conversations/messages/${sent.body.data.id}`, { method: 'DELETE' });
  assert.equal(theirs.status, 403);
  assert.equal(theirs.body.error.code, 'NOT_MESSAGE_SENDER');

  const mine = await alice.call(`/v1/conversations/messages/${sent.body.data.id}`, { method: 'DELETE' });
  assert.equal(mine.status, 204);

  const history = await bob.call(`/v1/conversations/${conversationId}/messages`);
  assert.equal(history.body.data.length, 1, 'the row stays so the thread keeps its order');
  assert.equal(history.body.data[0].deleted, true);
  assert.equal(history.body.data[0].body, '');
});

test('muting and leaving a conversation', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  const conversationId = opened.data.id;

  const muted = await bob.call(`/v1/conversations/${conversationId}/participation`, {
    method: 'PATCH',
    body: json({ muted: true }),
  });
  assert.equal(muted.body.data.muted, true);

  const left = await bob.call(`/v1/conversations/${conversationId}/participation`, {
    method: 'PATCH',
    body: json({ leave: true }),
  });
  assert.equal(left.body.data.hasLeft, true);

  const inbox = await bob.call('/v1/conversations');
  assert.ok(!inbox.body.data.some((c) => c.id === conversationId), 'a thread you left is out of your inbox');

  // Messaging again puts you back — that is what the dedupe key is for.
  const reopened = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  assert.equal(reopened.body.data.id, conversationId);
  const backAgain = await bob.call('/v1/conversations');
  assert.ok(backAgain.body.data.some((c) => c.id === conversationId));
});

test('a group needs more than one other person and keeps its title', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const carol = await signUp('Carol');

  const group = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ type: 'group', title: 'Ender 3 repair crew', participantIds: [bob.userId, carol.userId] }),
  });
  assert.equal(group.status, 201);
  assert.equal(group.body.data.title, 'Ender 3 repair crew');

  const seen = await carol.call(`/v1/conversations/${group.body.data.id}`);
  assert.equal(seen.status, 200);
  assert.equal(seen.body.data.participants.length, 3);
});

test('accepting an offer opens the thread where the job gets discussed', async () => {
  const requester = await signUp('Requester');
  const maker = await signUp('Maker');

  const request = await requester.call('/v1/print-requests', {
    method: 'POST',
    body: json({ title: 'A bracket that needs printing', budgetMax: 40 }),
  });
  const offer = await maker.call(`/v1/print-requests/${request.body.data.id}/offers`, {
    method: 'POST',
    body: json({ price: 30 }),
  });
  const accepted = await requester.call(`/v1/print-requests/offers/${offer.body.data.id}/accept`, {
    method: 'POST',
  });

  assert.equal(accepted.status, 200);
  assert.ok(accepted.body.data.conversationId, 'the handoff from the board to a thread');

  const thread = await maker.call(`/v1/conversations/${accepted.body.data.conversationId}`);
  assert.equal(thread.status, 200);
  assert.equal(thread.body.data.printRequestId, request.body.data.id);
});
