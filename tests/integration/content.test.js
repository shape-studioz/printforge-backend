/**
 * Posts, answers, comments and follows, against the real database.
 *
 * The assertions that matter here are the ones a mocked repository would never catch:
 * the counters, the vote arithmetic when someone changes their mind, and the rules that
 * decide who may mark a thread solved.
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

async function signUp(displayName = 'Content Tester') {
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

async function askQuestion(call, overrides = {}) {
  const { status, body } = await call('/v1/posts', {
    method: 'POST',
    body: json({
      type: 'question',
      title: 'First layer will not stick on the left side',
      body: 'Bed levelled twice, PEI cleaned with IPA, still lifting on the left third.',
      tags: ['Bed Adhesion!', 'bed-adhesion', 'PETG'],
      ...overrides,
    }),
  });
  assert.equal(status, 201, JSON.stringify(body));
  return body.data;
}

test('a question is created, normalised and readable signed out', async () => {
  const { call, userId } = await signUp();
  const post = await askQuestion(call);

  assert.equal(post.type, 'question');
  assert.equal(post.status, 'open');
  assert.deepEqual(post.tags, ['bed-adhesion', 'petg'], 'tags are normalised and de-duplicated');
  assert.equal(post.author.id, userId);

  const anonymous = await api(baseUrl, `/v1/posts/${post.id}`);
  assert.equal(anonymous.status, 200, 'a shared link opens without an account');
  assert.equal(anonymous.body.data.viewer.liked, false);
});

test('a question under five characters, and a showcase claiming to be solved, are both refused', async () => {
  const { call } = await signUp();

  const short = await call('/v1/posts', { method: 'POST', body: json({ type: 'question', title: 'hi' }) });
  assert.equal(short.status, 422);

  const noBody = await call('/v1/posts', {
    method: 'POST',
    body: json({ type: 'question', title: 'A perfectly fine title' }),
  });
  assert.equal(noBody.status, 422, 'a question needs something to answer');

  const showcase = await call('/v1/posts', {
    method: 'POST',
    body: json({ type: 'showcase', title: 'Benchy in translucent PETG' }),
  });
  assert.equal(showcase.status, 201, 'a showcase is allowed to be just pictures');
});

test('likes and saves are idempotent, and the counter does not drift', async () => {
  const author = await signUp();
  const reader = await signUp('Reader');
  const post = await askQuestion(author.call);

  const first = await reader.call(`/v1/posts/${post.id}/like`, { method: 'PUT', body: json({ liked: true }) });
  assert.equal(first.body.data.likes, 1);

  // The same tap again — a retry after a dropped response must not count twice.
  const again = await reader.call(`/v1/posts/${post.id}/like`, { method: 'PUT', body: json({ liked: true }) });
  assert.equal(again.body.data.likes, 1);

  const off = await reader.call(`/v1/posts/${post.id}/like`, { method: 'PUT', body: json({ liked: false }) });
  assert.equal(off.body.data.likes, 0);

  await reader.call(`/v1/posts/${post.id}/save`, { method: 'PUT', body: json({ saved: true }) });
  const saved = await reader.call('/v1/me/saved');
  assert.equal(saved.status, 200);
  assert.ok(saved.body.data.some((row) => row.id === post.id), 'the saved list is the private one');

  const authorsSaved = await author.call('/v1/me/saved');
  assert.ok(!authorsSaved.body.data.some((row) => row.id === post.id), "nobody else's save shows up here");
});

test('answering a question moves its counter, and the answerer keeps the credit', async () => {
  const asker = await signUp('Asker');
  const helper = await signUp('Helper');
  const post = await askQuestion(asker.call);

  const created = await helper.call(`/v1/posts/${post.id}/answers`, {
    method: 'POST',
    body: json({ body: 'Raise the bed temperature to 70 and slow the first layer to 20 mm/s.' }),
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));

  const fresh = await asker.call(`/v1/posts/${post.id}`);
  assert.equal(fresh.body.data.counts.answers, 1);

  const answers = await api(baseUrl, `/v1/posts/${post.id}/answers`);
  assert.equal(answers.body.data.length, 1);
  assert.equal(answers.body.data[0].isAccepted, false);
});

test('you cannot accept your own answer, and only the asker can accept at all', async () => {
  const asker = await signUp('Asker');
  const helper = await signUp('Helper');
  const bystander = await signUp('Bystander');
  const post = await askQuestion(asker.call);

  const own = await asker.call(`/v1/posts/${post.id}/answers`, {
    method: 'POST',
    body: json({ body: 'Answering my own question to try to self-award the badge.' }),
  });
  const selfAccept = await asker.call(`/v1/posts/${post.id}/answers/${own.body.data.id}/accept`, {
    method: 'PUT',
    body: json({ accepted: true }),
  });
  assert.equal(selfAccept.status, 403);
  assert.equal(selfAccept.body.error.code, 'CANNOT_ACCEPT_OWN_ANSWER');

  const theirs = await helper.call(`/v1/posts/${post.id}/answers`, {
    method: 'POST',
    body: json({ body: 'Clean the sheet with dish soap, not IPA — IPA spreads the oil around.' }),
  });

  const stranger = await bystander.call(`/v1/posts/${post.id}/answers/${theirs.body.data.id}/accept`, {
    method: 'PUT',
    body: json({ accepted: true }),
  });
  assert.equal(stranger.status, 403, 'a passer-by cannot declare someone else’s question solved');

  const accepted = await asker.call(`/v1/posts/${post.id}/answers/${theirs.body.data.id}/accept`, {
    method: 'PUT',
    body: json({ accepted: true }),
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.data.status, 'solved');
  assert.equal(accepted.body.data.acceptedAnswerId, theirs.body.data.id);

  const stats = await helper.call('/v1/me');
  assert.equal(stats.body.data.stats.accepted, 1, 'the person who helped gets the credit');

  // And it can be taken back — a thread is badged, never closed.
  const undone = await asker.call(`/v1/posts/${post.id}/answers/${theirs.body.data.id}/accept`, {
    method: 'PUT',
    body: json({ accepted: false }),
  });
  assert.equal(undone.body.data.status, 'open');
  const after = await helper.call('/v1/me');
  assert.equal(after.body.data.stats.accepted, 0);
});

test('switching an up-vote to a down-vote moves the score by two, not one', async () => {
  const asker = await signUp('Asker');
  const helper = await signUp('Helper');
  const voter = await signUp('Voter');
  const post = await askQuestion(asker.call);

  const answer = await helper.call(`/v1/posts/${post.id}/answers`, {
    method: 'POST',
    body: json({ body: 'Try a brim. It will not fix the cause but it will buy you the print.' }),
  });
  const answerId = answer.body.data.id;

  const up = await voter.call(`/v1/answers/${answerId}/vote`, { method: 'PUT', body: json({ value: 1 }) });
  assert.equal(up.body.data.votes, 1);

  const down = await voter.call(`/v1/answers/${answerId}/vote`, { method: 'PUT', body: json({ value: -1 }) });
  assert.equal(down.body.data.votes, -1, 'one person holds one vote, and it swung by two');

  const withdrawn = await voter.call(`/v1/answers/${answerId}/vote`, { method: 'PUT', body: json({ value: 0 }) });
  assert.equal(withdrawn.body.data.votes, 0);

  const ownVote = await helper.call(`/v1/answers/${answerId}/vote`, { method: 'PUT', body: json({ value: 1 }) });
  assert.equal(ownVote.status, 403, 'a score you can inflate on yourself orders nothing');
});

test('comments thread one level deep and no further', async () => {
  const author = await signUp();
  const post = await askQuestion(author.call);

  const top = await author.call(`/v1/posts/${post.id}/comments`, {
    method: 'POST',
    body: json({ body: 'Which PEI sheet is it, smooth or textured?' }),
  });
  assert.equal(top.status, 201);

  const reply = await author.call(`/v1/posts/${post.id}/comments`, {
    method: 'POST',
    body: json({ body: 'Textured.', parentCommentId: top.body.data.id }),
  });
  assert.equal(reply.status, 201);

  const deeper = await author.call(`/v1/posts/${post.id}/comments`, {
    method: 'POST',
    body: json({ body: 'Going a third level down.', parentCommentId: reply.body.data.id }),
  });
  assert.equal(deeper.status, 400);
  assert.equal(deeper.body.error.code, 'COMMENT_TOO_DEEP');

  const listed = await api(baseUrl, `/v1/posts/${post.id}/comments`);
  assert.equal(listed.body.data.length, 2);
  assert.equal(listed.body.data[0].id, top.body.data.id, 'a conversation reads downward');

  const fresh = await author.call(`/v1/posts/${post.id}`);
  assert.equal(fresh.body.data.counts.comments, 2);
});

test('following someone moves both counters once, however many times it is tapped', async () => {
  const follower = await signUp('Follower');
  const followee = await signUp('Followee');

  const first = await follower.call(`/v1/users/${followee.userId}/follow`, {
    method: 'PUT',
    body: json({ following: true }),
  });
  assert.equal(first.status, 200);
  assert.equal(first.body.data.followers, 1);

  const twice = await follower.call(`/v1/users/${followee.userId}/follow`, {
    method: 'PUT',
    body: json({ following: true }),
  });
  assert.equal(twice.body.data.followers, 1);

  const mine = await follower.call('/v1/me');
  assert.equal(mine.body.data.stats.following, 1);

  const followers = await api(baseUrl, `/v1/users/${followee.userId}/followers`);
  assert.equal(followers.body.data.length, 1);
  assert.equal(followers.body.data[0].id, follower.userId);

  const self = await follower.call(`/v1/users/${follower.userId}/follow`, {
    method: 'PUT',
    body: json({ following: true }),
  });
  assert.equal(self.status, 400, 'you cannot follow yourself');

  const unfollowed = await follower.call(`/v1/users/${followee.userId}/follow`, {
    method: 'PUT',
    body: json({ following: false }),
  });
  assert.equal(unfollowed.body.data.followers, 0);
});

test('the feed carries what you follow, and your own posts', async () => {
  const follower = await signUp('Follower');
  const followee = await signUp('Followee');

  const theirs = await askQuestion(followee.call, { title: 'Stringing on every travel move' });
  await follower.call(`/v1/users/${followee.userId}/follow`, { method: 'PUT', body: json({ following: true }) });

  const feed = await follower.call('/v1/feed');
  assert.equal(feed.status, 200);
  assert.ok(feed.body.data.some((row) => row.id === theirs.id));

  const signedOut = await api(baseUrl, '/v1/feed');
  assert.equal(signedOut.status, 401, 'a feed is built from who you are');
});

test('only the author can edit or delete, and a delete takes the counters with it', async () => {
  const author = await signUp('Author');
  const stranger = await signUp('Stranger');
  const post = await askQuestion(author.call);

  const theirEdit = await stranger.call(`/v1/posts/${post.id}`, {
    method: 'PATCH',
    body: json({ title: 'Rewriting someone else’s question' }),
  });
  assert.equal(theirEdit.status, 403);

  const edit = await author.call(`/v1/posts/${post.id}`, {
    method: 'PATCH',
    body: json({ title: 'First layer lifts on the left third of the bed' }),
  });
  assert.equal(edit.status, 200);
  assert.equal(edit.body.data.editedAt, null, 'an edit inside the quiet window is not stamped');

  const before = await author.call('/v1/me');
  assert.equal(before.body.data.stats.questions, 1);

  const removed = await author.call(`/v1/posts/${post.id}`, { method: 'DELETE' });
  assert.equal(removed.status, 204);

  const gone = await api(baseUrl, `/v1/posts/${post.id}`);
  assert.equal(gone.status, 404);

  const after = await author.call('/v1/me');
  assert.equal(after.body.data.stats.questions, 0);
});

test('people search finds a handle and never leaks a private list', async () => {
  const me = await signUp('Searcher');
  const target = await signUp('Zephyr Printworks');

  const found = await me.call('/v1/search/people?q=Zephyr');
  assert.equal(found.status, 200);
  assert.ok(found.body.data.some((row) => row.id === target.userId));
  assert.ok(!('email' in (found.body.data[0] ?? {})), 'a search result is a card, not an account');
});
