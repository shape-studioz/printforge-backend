/**
 * Private accounts, follow requests, post visibility, blocks and community chat, over HTTP.
 *
 * These share a file because they share a question: who may see whom. The cases that
 * matter most are the ones that must answer "no".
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
  await cleanupTestUsers();
  await stopTestServer();
});

async function signUp(displayName = 'Privacy Tester') {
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


const put = (who, path, body) => who.call(path, { method: 'PUT', body: json(body) });
const post = (who, path, body) => who.call(path, { method: 'POST', body: json(body) });
const follow = (who, whom, following = true) => put(who, `/v1/users/${whom.userId}/follow`, { following });
const goPrivate = (who, isPrivate = true) =>
  who.call('/v1/me', { method: 'PATCH', body: json({ isPrivate }) });
const counts = async (who) => (await who.call(`/v1/users/${who.userId}`)).body.data.stats;

async function ask(who, title, extra = {}) {
  const { status, body } = await post(who, '/v1/posts', {
    type: 'question',
    title,
    body: 'The first layer lifts at the corners after about ten minutes.',
    ...extra,
  });
  assert.equal(status, 201, JSON.stringify(body));
  return body.data.id;
}

async function community(owner, extra = {}) {
  const { status, body } = await post(owner, '/v1/communities', {
    name: `Room ${Math.random().toString(36).slice(2, 10)}`,
    description: 'A place to test the chat.',
    ...extra,
  });
  assert.equal(status, 201, JSON.stringify(body));
  return body.data.id;
}

// ── Private accounts and follow requests ─────────────────────────────────────

test('following a private account asks first, and approval makes it a follow', async () => {
  const [owner, fan] = [await signUp('Quiet Maker'), await signUp('Fan')];
  await goPrivate(owner);
  const postId = await ask(owner, 'Only my followers should read this');

  const asked = await follow(fan, owner);
  assert.equal(asked.body.data.following, false);
  assert.equal(asked.body.data.requested, true);
  assert.equal((await follow(fan, owner)).body.data.requested, true, 'asking twice is one request');
  assert.equal((await fan.call(`/v1/posts/${postId}`)).status, 404, 'asking is not following');

  const profile = (await fan.call(`/v1/users/${owner.userId}`)).body.data;
  assert.equal(profile.isPrivate, true);
  assert.deepEqual(profile.viewer, {
    isSelf: false, following: false, requested: true, blocked: false, canView: false,
  });
  assert.equal((await fan.call(`/v1/users/${owner.userId}/followers`)).body.error.code, 'PROFILE_PRIVATE');

  const queue = await owner.call('/v1/me/follow-requests');
  assert.deepEqual(queue.body.data.map((u) => u.id), [fan.userId]);

  const answer = await put(owner, `/v1/me/follow-requests/${fan.userId}`, { accept: true });
  assert.equal(answer.status, 200);
  assert.equal((await put(owner, `/v1/me/follow-requests/${fan.userId}`, { accept: true })).status, 404);

  assert.equal((await fan.call(`/v1/posts/${postId}`)).status, 200);
  assert.equal((await counts(owner)).followers, 1);
  assert.equal((await counts(fan)).following, 1);

  const told = await fan.call('/v1/notifications');
  assert.ok(told.body.data.some((n) => n.type === 'user.follow_accepted'));
});

test('a declined or withdrawn request leaves nothing behind', async () => {
  const [owner, fan] = [await signUp('Decliner'), await signUp('Asker')];
  await goPrivate(owner);

  await follow(fan, owner);
  await put(owner, `/v1/me/follow-requests/${fan.userId}`, { accept: false });
  assert.equal((await fan.call(`/v1/users/${owner.userId}`)).body.data.viewer.requested, false);

  await follow(fan, owner);
  await follow(fan, owner, false);
  assert.equal((await owner.call('/v1/me/follow-requests')).body.data.length, 0);
  assert.equal((await counts(owner)).followers, 0);
});

test('going public lets everyone waiting in, and counts them', async () => {
  const [owner, a, b] = [await signUp('Opening Up'), await signUp('First'), await signUp('Second')];
  await goPrivate(owner);
  await follow(a, owner);
  await follow(b, owner);
  assert.equal((await goPrivate(owner, false)).body.data.isPrivate, false);

  assert.equal((await counts(owner)).followers, 2);
  assert.equal((await counts(a)).following, 1);
  assert.equal((await a.call(`/v1/users/${owner.userId}`)).body.data.viewer.following, true);
});

// ── Who sees a post ──────────────────────────────────────────────────────────

test('each visibility reaches exactly the people it names, by link and in lists', async () => {
  const [author, follower, stranger] = [await signUp('Author'), await signUp('Follower'), await signUp('Stranger')];
  await follow(follower, author);

  const ids = {
    public: await ask(author, 'Everyone may read this one'),
    followers: await ask(author, 'Followers may read this one', { visibility: 'followers' }),
    private: await ask(author, 'Nobody else may read this one', { visibility: 'private' }),
  };
  const signedOut = { call: (path) => api(baseUrl, path) };
  const expected = [
    [author, ['public', 'followers', 'private']],
    [follower, ['public', 'followers']],
    [stranger, ['public']],
    [signedOut, ['public']],
  ];

  for (const [who, visible] of expected) {
    const listed = (await who.call(`/v1/users/${author.userId}/posts`)).body.data.map((p) => p.id);
    for (const [name, id] of Object.entries(ids)) {
      const shouldSee = visible.includes(name);
      assert.equal((await who.call(`/v1/posts/${id}`)).status, shouldSee ? 200 : 404, name);
      assert.equal(listed.includes(id), shouldSee, `${name} in the list`);
    }
  }

  for (const path of ['answers', 'comments']) {
    assert.equal((await stranger.call(`/v1/posts/${ids.followers}/${path}`)).status, 404);
  }
  assert.notEqual((await post(stranger, `/v1/posts/${ids.followers}/answers`, { body: 'Let me in, I can help you.' })).status, 201);
});

test('visibility can be changed afterwards, and an unknown one is refused', async () => {
  const [author, reader] = [await signUp('Changer'), await signUp('Reader')];
  const id = await ask(author, 'This will be hidden later on');
  const patched = await author.call(`/v1/posts/${id}`, { method: 'PATCH', body: json({ visibility: 'private' }) });
  assert.equal(patched.status, 200);
  assert.equal((await reader.call(`/v1/posts/${id}`)).status, 404);

  const bad = await post(author, '/v1/posts', { type: 'question', title: 'Bad visibility', body: 'Long enough body text here.', visibility: 'friends' });
  assert.equal(bad.status, 422);
});

// ── Blocking ─────────────────────────────────────────────────────────────────

test('a block hides both people, ends the follow, and stops an open thread', async () => {
  const [a, b] = [await signUp('Blocker'), await signUp('Blocked')];
  await follow(a, b);
  await follow(b, a);
  const postId = await ask(a, 'Will the blocked person see this');
  const thread = (await post(a, '/v1/conversations', { participantIds: [b.userId] })).body.data.id;

  await put(a, `/v1/users/${b.userId}/block`, { blocked: true });

  assert.deepEqual([(await counts(a)).followers, (await counts(a)).following], [0, 0]);
  assert.equal((await b.call(`/v1/posts/${postId}`)).status, 404);
  assert.equal((await b.call(`/v1/users/${a.userId}`)).status, 404);
  assert.equal((await a.call(`/v1/users/${b.userId}`)).body.data.viewer.blocked, true);
  assert.equal((await follow(b, a)).status, 404);
  for (const who of [a, b]) {
    const sent = await post(who, `/v1/conversations/${thread}/messages`, { body: 'Hello?' });
    assert.equal(sent.body.error.code, 'USER_BLOCKED');
  }
  assert.notEqual((await post(b, '/v1/conversations', { participantIds: [a.userId] })).status, 201);

  await put(a, `/v1/users/${b.userId}/block`, { blocked: false });
  assert.equal((await post(b, `/v1/conversations/${thread}/messages`, { body: 'Hi again' })).status, 201);
});

// ── Community chat ───────────────────────────────────────────────────────────

test('members share one room, and only members get in', async () => {
  const [owner, member, outsider] = [await signUp('Owner'), await signUp('Member'), await signUp('Outsider')];
  const id = await community(owner);
  await post(member, `/v1/communities/${id}/join`, {});

  const [one, two] = await Promise.all([
    put(owner, `/v1/conversations/community/${id}`, {}),
    put(member, `/v1/conversations/community/${id}`, {}),
  ]);
  assert.equal(one.status, 200, JSON.stringify(one.body));
  assert.equal(one.body.data.id, two.body.data.id);
  const room = one.body.data.id;

  await post(owner, `/v1/conversations/${room}/messages`, { body: 'Welcome in.' });
  const seen = await member.call(`/v1/conversations/${room}/messages`);
  assert.equal(seen.body.data[0].body, 'Welcome in.');

  assert.equal((await put(outsider, `/v1/conversations/community/${id}`, {})).status, 403);
  assert.notEqual((await outsider.call(`/v1/conversations/${room}/messages`)).status, 200);
  assert.equal((await post(outsider, '/v1/conversations', { type: 'community', communityId: id, participantIds: [owner.userId] })).status, 422);

  await put(member, `/v1/users/${owner.userId}/block`, { blocked: true });
  assert.equal((await member.call(`/v1/conversations/${room}/messages`)).body.data.length, 0);
});

test('leaving the community, or closing it, ends the chat', async () => {
  const [owner, member] = [await signUp('Closer'), await signUp('Leaver')];
  const id = await community(owner);
  await post(member, `/v1/communities/${id}/join`, {});
  await put(owner, `/v1/conversations/community/${id}`, {});
  const room = (await put(member, `/v1/conversations/community/${id}`, {})).body.data.id;

  const left = await post(member, `/v1/communities/${id}/leave`, {});
  assert.ok(left.status < 300, `${left.status}`);
  assert.notEqual((await post(member, `/v1/conversations/${room}/messages`, { body: 'Still here?' })).status, 201);

  await owner.call(`/v1/communities/${id}`, { method: 'DELETE' });
  assert.notEqual((await post(owner, `/v1/conversations/${room}/messages`, { body: 'Echo' })).status, 201);
});

test('online counts the members who were just here, and nobody else', async () => {
  const [owner, member] = [await signUp('Online One'), await signUp('Online Two')];
  const id = await community(owner);
  await post(member, `/v1/communities/${id}/join`, {});
  assert.equal((await owner.call(`/v1/communities/${id}`)).body.data.counts.online, 2);

  await query("UPDATE public.users SET last_seen_at = now() - INTERVAL '10 minutes' WHERE id = $1", [member.userId]);
  assert.equal((await owner.call(`/v1/communities/${id}`)).body.data.counts.online, 1);
  await member.call('/v1/me');
  assert.equal((await owner.call(`/v1/communities/${id}`)).body.data.counts.online, 2, 'any request counts');
});
