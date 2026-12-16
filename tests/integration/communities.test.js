/**
 * Communities: the directory, joining, moderation and the gated feed.
 *
 * The assertions worth having here are the ones about who may do what — a private
 * room's posts, the last owner, a ban that holds — because those are the ones that
 * quietly stop working and nobody notices until someone is let in who should not be.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, stopTestServer, api } from '../helpers/app.js';
import { testEmail, cleanupTestUsers } from '../helpers/db.js';
import { query } from '../../src/adapters/service-providers/postgres/pool.js';

let baseUrl;
const PASSWORD = 'correct horse battery staple';
const json = (body) => JSON.stringify(body);

before(async () => {
  baseUrl = await startTestServer();
  await cleanupTestUsers();
});

after(async () => {
  // Communities cascade from their creator, but a room handed to someone else would
  // outlive them — so the sweep is by name, which only this file uses.
  await query("DELETE FROM public.communities WHERE name LIKE 'Test Room%'");
  await cleanupTestUsers();
  await stopTestServer();
});

async function signUp(displayName = 'Community Tester') {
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
  return { userId: body.data.user.id, call };
}

let roomNo = 0;
async function createRoom(call, overrides = {}) {
  roomNo += 1;
  const { status, body } = await call('/v1/communities', {
    method: 'POST',
    body: json({ name: `Test Room ${Date.now()}${roomNo}`, description: 'A room for testing.', ...overrides }),
  });
  assert.equal(status, 201, JSON.stringify(body));
  return body.data;
}

test('creating a community makes you its owner and its first member', async () => {
  const { call, userId } = await signUp();
  const room = await createRoom(call, { rules: ['Be kind', 'No reposts'], tags: ['Bed Adhesion!'] });

  assert.match(room.slug, /^test-room-\d+$/);
  assert.equal(room.createdBy, userId);
  assert.equal(room.counts.members, 1, 'the owner is counted the moment the room exists');
  assert.deepEqual(room.rules, ['Be kind', 'No reposts']);
  assert.deepEqual(room.tags, ['bed-adhesion']);
  assert.equal(room.viewer.role, 'owner');
  assert.equal(room.viewer.canModerate, true);
});

test('a community is reachable by its slug, because that is what gets shared', async () => {
  const { call } = await signUp();
  const room = await createRoom(call);

  const bySlug = await api(baseUrl, `/v1/communities/${room.slug}`);
  assert.equal(bySlug.status, 200);
  assert.equal(bySlug.body.data.id, room.id);

  const byId = await api(baseUrl, `/v1/communities/${room.id}`);
  assert.equal(byId.body.data.slug, room.slug);
});

test('an open room admits you; the counter moves once however many times you tap', async () => {
  const owner = await signUp('Owner');
  const joiner = await signUp('Joiner');
  const room = await createRoom(owner.call);

  const first = await joiner.call(`/v1/communities/${room.id}/join`, { method: 'POST' });
  assert.equal(first.status, 200);
  assert.equal(first.body.data.status, 'active');
  assert.equal(first.body.data.members, 2);

  const again = await joiner.call(`/v1/communities/${room.id}/join`, { method: 'POST' });
  assert.equal(again.body.data.members, 2);

  const mine = await joiner.call('/v1/communities/mine');
  assert.ok(mine.body.data.some((c) => c.id === room.id));

  const left = await joiner.call(`/v1/communities/${room.id}/leave`, { method: 'POST' });
  assert.equal(left.body.data.members, 1);
});

test('a request-to-join room queues you, and a pending request is not a member', async () => {
  const owner = await signUp('Owner');
  const asker = await signUp('Asker');
  const room = await createRoom(owner.call, { joinPolicy: 'request' });

  const requested = await asker.call(`/v1/communities/${room.id}/join`, { method: 'POST' });
  assert.equal(requested.body.data.status, 'pending');
  assert.equal(requested.body.data.members, 1, 'a room must not count people it has not let in');

  const theirView = await asker.call(`/v1/communities/${room.id}`);
  assert.equal(theirView.body.data.viewer.pending, true);
  assert.equal(theirView.body.data.viewer.canPost, false);

  // The queue is the moderators' and nobody else's.
  const peeking = await asker.call(`/v1/communities/${room.id}/members?status=pending`);
  assert.equal(peeking.status, 403);

  const queue = await owner.call(`/v1/communities/${room.id}/members?status=pending`);
  assert.equal(queue.status, 200);
  assert.equal(queue.body.data.length, 1);
  assert.equal(queue.body.data[0].id, asker.userId);

  const approved = await owner.call(`/v1/communities/${room.id}/members/${asker.userId}`, {
    method: 'PUT',
    body: json({ status: 'active' }),
  });
  assert.equal(approved.status, 200);

  const after = await asker.call(`/v1/communities/${room.id}`);
  assert.equal(after.body.data.viewer.member, true);
  assert.equal(after.body.data.counts.members, 2);
});

test("a private room is findable, but its posts are not", async () => {
  const owner = await signUp('Owner');
  const stranger = await signUp('Stranger');
  const room = await createRoom(owner.call, { visibility: 'private' });

  await owner.call('/v1/posts', {
    method: 'POST',
    body: json({
      type: 'question',
      title: 'Something only members should read',
      body: 'The body of a private post, written inside a private room.',
      communityId: room.id,
    }),
  });

  const header = await stranger.call(`/v1/communities/${room.id}`);
  assert.equal(header.status, 200, 'you can find it, which is how you come to join it');

  const posts = await stranger.call(`/v1/communities/${room.id}/posts`);
  assert.equal(posts.status, 403);
  assert.equal(posts.body.error.code, 'COMMUNITY_PRIVATE');

  const theirs = await owner.call(`/v1/communities/${room.id}/posts`);
  assert.equal(theirs.body.data.length, 1);
});

test('you cannot post into a room you have not joined', async () => {
  const owner = await signUp('Owner');
  const outsider = await signUp('Outsider');
  const room = await createRoom(owner.call);

  const refused = await outsider.call('/v1/posts', {
    method: 'POST',
    body: json({
      type: 'question',
      title: 'Posting into a room I am not in',
      body: 'This should not be allowed to land anywhere.',
      communityId: room.id,
    }),
  });
  assert.equal(refused.status, 403);
  assert.equal(refused.body.error.code, 'NOT_COMMUNITY_MEMBER');

  await outsider.call(`/v1/communities/${room.id}/join`, { method: 'POST' });
  const allowed = await outsider.call('/v1/posts', {
    method: 'POST',
    body: json({
      type: 'question',
      title: 'Posting into a room I have now joined',
      body: 'This one should land, and should move the room’s post count.',
      communityId: room.id,
    }),
  });
  assert.equal(allowed.status, 201);

  const header = await owner.call(`/v1/communities/${room.id}`);
  assert.equal(header.body.data.counts.posts, 1);
});

test('the last owner cannot walk out and leave the room unmoderated', async () => {
  const owner = await signUp('Owner');
  const member = await signUp('Member');
  const room = await createRoom(owner.call);
  await member.call(`/v1/communities/${room.id}/join`, { method: 'POST' });

  const stuck = await owner.call(`/v1/communities/${room.id}/leave`, { method: 'POST' });
  assert.equal(stuck.status, 400);
  assert.equal(stuck.body.error.code, 'LAST_OWNER_CANNOT_LEAVE');

  // Hand it on, and the door opens.
  await owner.call(`/v1/communities/${room.id}/members/${member.userId}`, {
    method: 'PUT',
    body: json({ role: 'owner' }),
  });
  const left = await owner.call(`/v1/communities/${room.id}/leave`, { method: 'POST' });
  assert.equal(left.status, 200);
});

test('a moderator cannot act on an owner, and a ban holds', async () => {
  const owner = await signUp('Owner');
  const mod = await signUp('Mod');
  const pest = await signUp('Pest');
  const room = await createRoom(owner.call);

  await mod.call(`/v1/communities/${room.id}/join`, { method: 'POST' });
  await pest.call(`/v1/communities/${room.id}/join`, { method: 'POST' });
  await owner.call(`/v1/communities/${room.id}/members/${mod.userId}`, {
    method: 'PUT',
    body: json({ role: 'moderator' }),
  });

  const coup = await mod.call(`/v1/communities/${room.id}/members/${owner.userId}`, {
    method: 'PUT',
    body: json({ role: 'member' }),
  });
  assert.equal(coup.status, 403, 'a moderator cannot demote the person who appointed them');

  const banned = await mod.call(`/v1/communities/${room.id}/members/${pest.userId}`, {
    method: 'PUT',
    body: json({ status: 'banned' }),
  });
  assert.equal(banned.status, 200);

  const header = await owner.call(`/v1/communities/${room.id}`);
  assert.equal(header.body.data.counts.members, 2, 'a banned person stops being counted');

  const rejoin = await pest.call(`/v1/communities/${room.id}/join`, { method: 'POST' });
  assert.equal(rejoin.status, 403);
  assert.equal(rejoin.body.error.code, 'COMMUNITY_BANNED');
});

test('only staff can edit the settings, and the address never changes', async () => {
  const owner = await signUp('Owner');
  const member = await signUp('Member');
  const room = await createRoom(owner.call);
  await member.call(`/v1/communities/${room.id}/join`, { method: 'POST' });

  const refused = await member.call(`/v1/communities/${room.id}`, {
    method: 'PATCH',
    body: json({ description: 'Rewriting someone else’s room.' }),
  });
  assert.equal(refused.status, 403);

  const edited = await owner.call(`/v1/communities/${room.id}`, {
    method: 'PATCH',
    body: json({ description: 'Now with a better description.', joinPolicy: 'request' }),
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.data.description, 'Now with a better description.');
  assert.equal(edited.body.data.joinPolicy, 'request');
  assert.equal(edited.body.data.slug, room.slug, 'the address a link points at is not editable');
});

test('the directory searches, and a taken address is a 409', async () => {
  const { call } = await signUp();
  const room = await createRoom(call, { name: `Test Room Resin ${Date.now()}`, tech: 'RESIN' });

  const found = await api(baseUrl, `/v1/communities?q=${encodeURIComponent('Resin')}`);
  assert.equal(found.status, 200);
  assert.ok(found.body.data.some((c) => c.id === room.id));

  const clash = await call('/v1/communities', {
    method: 'POST',
    body: json({ name: room.name }),
  });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.error.code, 'COMMUNITY_SLUG_TAKEN');
});

test('closing a community keeps the posts written in it', async () => {
  const owner = await signUp('Owner');
  const room = await createRoom(owner.call);

  const post = await owner.call('/v1/posts', {
    method: 'POST',
    body: json({
      type: 'question',
      title: 'A question asked inside a room that later closed',
      body: 'Closing the room must not take this answer away from the next person.',
      communityId: room.id,
    }),
  });

  const closed = await owner.call(`/v1/communities/${room.id}`, { method: 'DELETE' });
  assert.equal(closed.status, 204);

  const gone = await api(baseUrl, `/v1/communities/${room.id}`);
  assert.equal(gone.status, 404);

  const survives = await api(baseUrl, `/v1/posts/${post.body.data.id}`);
  assert.equal(survives.status, 200, 'the post returns to the global feed rather than vanishing');
});
