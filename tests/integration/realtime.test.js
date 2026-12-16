/**
 * The socket namespace, against a real server.
 *
 * This file builds its own container so it can attach the realtime service the way the
 * entry point does — everywhere else the emits are no-ops, which is the point of the
 * port. What is checked here is the part that cannot be checked over HTTP: that the
 * handshake refuses a stranger, that a room is only joined after the same membership
 * check the REST path makes, and that a message sent over HTTP arrives on the socket.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createContainer } from '../../src/infrastructure/container.js';
import { createExpressApp } from '../../src/infrastructure/http/express-app.js';
import { testEmail, cleanupTestUsers } from '../helpers/db.js';

const PASSWORD = 'correct horse battery staple';
const json = (body) => JSON.stringify(body);

let container;
let server;
let baseUrl;
const sockets = [];

before(async () => {
  await cleanupTestUsers();

  container = createContainer();
  const app = createExpressApp({
    controllers: container.controllers,
    middleware: container.middleware,
    callback: container.callback,
    config: container.config,
  });

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  container.services.realtime.attach(server, {
    tokenService: container.services.tokenService,
    conversationRepository: container.repositories.conversationRepository,
    config: container.config,
  });
});

after(async () => {
  for (const socket of sockets) socket.close();
  await container.services.realtime.close();
  await new Promise((resolve) => server.close(resolve));
  await cleanupTestUsers();
  await container.shutdown();
});

async function api(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

async function signUp(displayName = 'Socket Tester') {
  const { body } = await api('/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: json({ email: testEmail(), password: PASSWORD, displayName }),
  });
  const token = body.data.tokens.accessToken;
  const call = (path, options = {}) =>
    api(path, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  return { userId: body.data.user.id, token, call };
}

function openSocket(token) {
  const socket = connect(baseUrl, {
    path: '/ws',
    auth: { token },
    transports: ['websocket'],
    reconnection: false,
  });
  sockets.push(socket);
  return socket;
}

/** Resolve on the first matching event, or reject rather than hang the suite. */
function waitFor(socket, event, ms = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), ms);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

test('the handshake refuses a socket with no token, and one with a bad token', async () => {
  for (const token of [undefined, 'not-a-token']) {
    const socket = openSocket(token);
    const err = await new Promise((resolve) => socket.on('connect_error', resolve));
    assert.equal(err.message, 'UNAUTHENTICATED', 'and says nothing about why');
    socket.close();
  }
});

test('a message sent over HTTP arrives on the socket', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');

  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  const conversationId = opened.data.id;

  const socket = openSocket(bob.token);
  await waitFor(socket, 'connect');

  const joined = await new Promise((resolve) => socket.emit('conversation:join', conversationId, resolve));
  assert.deepEqual(joined, { ok: true });

  const arriving = waitFor(socket, 'message:new');
  await alice.call(`/v1/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: json({ body: 'Printed and packed, posting tomorrow.' }),
  });

  const message = await arriving;
  assert.equal(message.body, 'Printed and packed, posting tomorrow.');
  assert.equal(message.conversationId, conversationId);
  assert.equal(message.sender.id, alice.userId);
  assert.equal(message.viewer, undefined, 'one payload reaches several people, so it claims nothing about "mine"');
});

test('a stranger cannot join a conversation room', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const stranger = await signUp('Stranger');

  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });

  const socket = openSocket(stranger.token);
  await waitFor(socket, 'connect');

  const refused = await new Promise((resolve) =>
    socket.emit('conversation:join', opened.data.id, resolve),
  );
  assert.deepEqual(refused, { ok: false, error: 'NOT_A_PARTICIPANT' });
});

test("every one of a person's devices hears about a new conversation activity", async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');

  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });

  // Bob is signed in but is not reading this thread — his inbox badge still moves.
  const socket = openSocket(bob.token);
  await waitFor(socket, 'connect');

  const updated = waitFor(socket, 'conversation:updated');
  await alice.call(`/v1/conversations/${opened.data.id}/messages`, {
    method: 'POST',
    body: json({ body: 'Are you still there?' }),
  });

  const payload = await updated;
  assert.equal(payload.conversationId, opened.data.id);
  assert.equal(payload.lastMessage.body, 'Are you still there?');
});

test('typing is relayed to the room and never to the sender', async () => {
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');

  const { body: opened } = await alice.call('/v1/conversations', {
    method: 'POST',
    body: json({ participantIds: [bob.userId] }),
  });
  const conversationId = opened.data.id;

  const hers = openSocket(alice.token);
  const his = openSocket(bob.token);
  await Promise.all([waitFor(hers, 'connect'), waitFor(his, 'connect')]);
  await Promise.all([
    new Promise((r) => hers.emit('conversation:join', conversationId, r)),
    new Promise((r) => his.emit('conversation:join', conversationId, r)),
  ]);

  let echoed = false;
  hers.on('typing', () => {
    echoed = true;
  });

  const seen = waitFor(his, 'typing');
  hers.emit('typing', { conversationId, typing: true });

  const payload = await seen;
  assert.equal(payload.userId, alice.userId);
  assert.equal(payload.typing, true);
  assert.equal(echoed, false, 'you do not watch yourself type');
});
