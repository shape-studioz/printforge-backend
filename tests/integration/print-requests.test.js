/**
 * "Find a Maker": the board, the bids, and the ladder a job climbs.
 *
 * The assertions that matter are about money arithmetic, who may see which offers, and
 * what accepting one does to all the others — the three things that, when wrong, cost
 * somebody real money or real time.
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

async function signUp(displayName = 'Request Tester') {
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

async function postRequest(call, overrides = {}) {
  const { status, body } = await call('/v1/print-requests', {
    method: 'POST',
    body: json({
      title: 'Need a replacement gear for a coffee grinder',
      notes: 'Original snapped. I have the model file.',
      quantity: 2,
      budgetMin: 12.5,
      budgetMax: 30,
      city: 'Ahmedabad',
      ...overrides,
    }),
  });
  assert.equal(status, 201, JSON.stringify(body));
  return body.data;
}

test('a request keeps money exact and hands it back with its currency', async () => {
  const { call, userId } = await signUp();
  const request = await postRequest(call);

  assert.equal(request.status, 'open');
  assert.deepEqual(request.budget.min, { amount: 12.5, currency: 'USD' });
  assert.deepEqual(request.budget.max, { amount: 30, currency: 'USD' });
  assert.equal(request.requester.id, userId);
  assert.equal(request.counts.offers, 0);
  assert.equal(request.viewer.isMine, true);
});

test('a backwards budget and half a position are both refused', async () => {
  const { call } = await signUp();

  const backwards = await call('/v1/print-requests', {
    method: 'POST',
    body: json({ title: 'A budget the wrong way round', budgetMin: 100, budgetMax: 10 }),
  });
  assert.equal(backwards.status, 422);

  const halfPosition = await call('/v1/print-requests', {
    method: 'POST',
    body: json({ title: 'Only half a position given', lat: 23.02 }),
  });
  assert.equal(halfPosition.status, 422);
});

test('the board never hands out a requester’s coordinates', async () => {
  const { call } = await signUp();
  await postRequest(call, { lat: 23.0225, lng: 72.5714 });

  const board = await api(baseUrl, '/v1/print-requests?status=open');
  assert.equal(board.status, 200);
  const card = board.body.data[0];
  assert.ok(card.location.city);
  assert.ok(!('lat' in card.location), 'a city, never a doorstep');
  assert.ok(!('lng' in card.location));
});

test('"near me" orders by true distance and stays inside the radius', async () => {
  const { call } = await signUp();
  // Ahmedabad, and a point roughly 900 km away.
  const near = await postRequest(call, { title: 'A job close to home', lat: 23.0225, lng: 72.5714 });
  const far = await postRequest(call, { title: 'A job a long way away', lat: 28.6139, lng: 77.209 });

  const within = await api(baseUrl, '/v1/print-requests?lat=23.03&lng=72.58&radiusKm=50&sort=nearest');
  assert.equal(within.status, 200);
  const ids = within.body.data.map((r) => r.id);
  assert.ok(ids.includes(near.id));
  assert.ok(!ids.includes(far.id), 'a 900 km job is not within 50 km');
  assert.ok(within.body.data[0].distanceKm < 5);

  const wide = await api(baseUrl, '/v1/print-requests?lat=23.03&lng=72.58&sort=nearest');
  assert.deepEqual(
    wide.body.data.filter((r) => [near.id, far.id].includes(r.id)).map((r) => r.id),
    [near.id, far.id],
    'nearest first',
  );
});

test('you cannot bid on your own job, and you cannot bid twice', async () => {
  const requester = await signUp('Requester');
  const maker = await signUp('Maker');
  const request = await postRequest(requester.call);

  const own = await requester.call(`/v1/print-requests/${request.id}/offers`, {
    method: 'POST',
    body: json({ price: 20 }),
  });
  assert.equal(own.status, 403);
  assert.equal(own.body.error.code, 'CANNOT_OFFER_OWN_REQUEST');

  const first = await maker.call(`/v1/print-requests/${request.id}/offers`, {
    method: 'POST',
    body: json({ price: 18.75, etaDays: 4, message: 'PETG, 40% infill, ready Thursday.' }),
  });
  assert.equal(first.status, 201);
  assert.deepEqual(first.body.data.price, { amount: 18.75, currency: 'USD' });

  const second = await maker.call(`/v1/print-requests/${request.id}/offers`, {
    method: 'POST',
    body: json({ price: 15 }),
  });
  assert.equal(second.status, 409);
  assert.equal(second.body.error.code, 'OFFER_ALREADY_MADE');

  // The first offer moves the job off the open shelf and into a conversation.
  const fresh = await requester.call(`/v1/print-requests/${request.id}`);
  assert.equal(fresh.body.data.status, 'in_discussion');
  assert.equal(fresh.body.data.counts.offers, 1);
});

test('a maker sees only their own offer; the requester sees them all', async () => {
  const requester = await signUp('Requester');
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const request = await postRequest(requester.call);

  await alice.call(`/v1/print-requests/${request.id}/offers`, { method: 'POST', body: json({ price: 25 }) });
  await bob.call(`/v1/print-requests/${request.id}/offers`, { method: 'POST', body: json({ price: 19 }) });

  const theirs = await alice.call(`/v1/print-requests/${request.id}`);
  assert.equal(theirs.body.data.offers, null, "another maker's price is not theirs to read");
  assert.equal(theirs.body.data.myOffer.price.amount, 25);
  assert.equal(theirs.body.data.viewer.canOffer, false);

  const listing = await alice.call(`/v1/print-requests/${request.id}/offers`);
  assert.equal(listing.status, 403);

  const mine = await requester.call(`/v1/print-requests/${request.id}/offers`);
  assert.equal(mine.status, 200);
  assert.equal(mine.body.data.length, 2);
  assert.equal(mine.body.data[0].price.amount, 19, 'cheapest first — the requester is comparing');
});

test('accepting one offer declines the rest, in one move', async () => {
  const requester = await signUp('Requester');
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const request = await postRequest(requester.call);

  const aliceOffer = await alice.call(`/v1/print-requests/${request.id}/offers`, {
    method: 'POST',
    body: json({ price: 25 }),
  });
  await bob.call(`/v1/print-requests/${request.id}/offers`, { method: 'POST', body: json({ price: 19 }) });

  const stolen = await bob.call(`/v1/print-requests/offers/${aliceOffer.body.data.id}/accept`, { method: 'POST' });
  assert.equal(stolen.status, 403, 'only the person who asked picks the maker');

  const accepted = await requester.call(`/v1/print-requests/offers/${aliceOffer.body.data.id}/accept`, {
    method: 'POST',
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.data.status, 'accepted');
  assert.equal(accepted.body.data.acceptedMakerId, alice.userId);

  const offers = await requester.call(`/v1/print-requests/${request.id}/offers`);
  const byMaker = Object.fromEntries(offers.body.data.map((o) => [o.maker.id, o.status]));
  assert.equal(byMaker[alice.userId], 'accepted');
  assert.equal(byMaker[bob.userId], 'declined', 'nobody is left waiting on a job that is gone');

  // And the job is closed to new bids.
  const late = await bob.call(`/v1/print-requests/${request.id}/offers`, {
    method: 'POST',
    body: json({ price: 5 }),
  });
  assert.equal(late.status, 400);
  assert.equal(late.body.error.code, 'REQUEST_CLOSED');
});

test('the ladder only goes the way it is drawn, and only for the right person', async () => {
  const requester = await signUp('Requester');
  const maker = await signUp('Maker');
  const stranger = await signUp('Stranger');
  const request = await postRequest(requester.call);

  const offer = await maker.call(`/v1/print-requests/${request.id}/offers`, {
    method: 'POST',
    body: json({ price: 22 }),
  });
  await requester.call(`/v1/print-requests/offers/${offer.body.data.id}/accept`, { method: 'POST' });

  const skipped = await maker.call(`/v1/print-requests/${request.id}/status`, {
    method: 'PUT',
    body: json({ status: 'completed' }),
  });
  assert.equal(skipped.status, 422, 'accepted does not jump straight to completed');
  assert.equal(skipped.body.error.details[0].message, 'A request cannot go from accepted to completed.');

  const outsider = await stranger.call(`/v1/print-requests/${request.id}/status`, {
    method: 'PUT',
    body: json({ status: 'in_progress' }),
  });
  assert.equal(outsider.status, 403);

  const started = await maker.call(`/v1/print-requests/${request.id}/status`, {
    method: 'PUT',
    body: json({ status: 'in_progress' }),
  });
  assert.equal(started.status, 200);

  const done = await maker.call(`/v1/print-requests/${request.id}/status`, {
    method: 'PUT',
    body: json({ status: 'completed' }),
  });
  assert.equal(done.status, 200);

  const makerProfile = await maker.call('/v1/me');
  assert.equal(makerProfile.body.data.stats.prints, 1, 'a finished job is what the prints count means');

  const reopened = await requester.call(`/v1/print-requests/${request.id}/status`, {
    method: 'PUT',
    body: json({ status: 'open' }),
  });
  assert.equal(reopened.status, 422, 'completed is the end of the line');
});

test('a maker can withdraw while pending, and not after being accepted', async () => {
  const requester = await signUp('Requester');
  const maker = await signUp('Maker');
  const request = await postRequest(requester.call);

  const offer = await maker.call(`/v1/print-requests/${request.id}/offers`, {
    method: 'POST',
    body: json({ price: 30 }),
  });

  const mine = await maker.call('/v1/print-requests/offers/mine');
  assert.equal(mine.body.data.length, 1);
  assert.equal(mine.body.data[0].request.title, request.title);

  const withdrawn = await maker.call(`/v1/print-requests/offers/${offer.body.data.id}/respond`, {
    method: 'POST',
    body: json({ action: 'withdraw' }),
  });
  assert.equal(withdrawn.status, 200);
  assert.equal(withdrawn.body.data.status, 'withdrawn');

  const after = await requester.call(`/v1/print-requests/${request.id}`);
  assert.equal(after.body.data.counts.offers, 0, 'the count is of live offers');

  // Withdrawing frees the maker to bid again — the old row stays for the record.
  const second = await maker.call(`/v1/print-requests/${request.id}/offers`, {
    method: 'POST',
    body: json({ price: 26 }),
  });
  assert.equal(second.status, 201);

  await requester.call(`/v1/print-requests/offers/${second.body.data.id}/accept`, { method: 'POST' });
  const tooLate = await maker.call(`/v1/print-requests/offers/${second.body.data.id}/respond`, {
    method: 'POST',
    body: json({ action: 'withdraw' }),
  });
  assert.equal(tooLate.status, 400);
  assert.equal(tooLate.body.error.code, 'OFFER_ALREADY_ACCEPTED');
});

test('cancelling a job declines everyone waiting on it', async () => {
  const requester = await signUp('Requester');
  const alice = await signUp('Alice');
  const bob = await signUp('Bob');
  const request = await postRequest(requester.call);

  await alice.call(`/v1/print-requests/${request.id}/offers`, { method: 'POST', body: json({ price: 25 }) });
  await bob.call(`/v1/print-requests/${request.id}/offers`, { method: 'POST', body: json({ price: 19 }) });

  const cancelled = await requester.call(`/v1/print-requests/${request.id}`, { method: 'DELETE' });
  assert.equal(cancelled.status, 204);

  const after = await requester.call(`/v1/print-requests/${request.id}`);
  assert.equal(after.body.data.status, 'cancelled');
  assert.deepEqual(
    [...new Set(after.body.data.offers.map((o) => o.status))],
    ['declined'],
    'nobody is left waiting on a cancelled job',
  );
});

test('the terms are frozen once a maker is on the job', async () => {
  const requester = await signUp('Requester');
  const maker = await signUp('Maker');
  const request = await postRequest(requester.call);

  const edited = await requester.call(`/v1/print-requests/${request.id}`, {
    method: 'PATCH',
    body: json({ quantity: 5, budgetMax: 60 }),
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.data.quantity, 5);
  assert.equal(edited.body.data.budget.max.amount, 60);

  const offer = await maker.call(`/v1/print-requests/${request.id}/offers`, {
    method: 'POST',
    body: json({ price: 40 }),
  });
  await requester.call(`/v1/print-requests/offers/${offer.body.data.id}/accept`, { method: 'POST' });

  const frozen = await requester.call(`/v1/print-requests/${request.id}`, {
    method: 'PATCH',
    body: json({ quantity: 50 }),
  });
  assert.equal(frozen.status, 400, 'changing the job under an agreed price is how trust goes');
  assert.equal(frozen.body.error.code, 'REQUEST_CLOSED');
});

test('"mine" has both sides: jobs I posted and jobs I won', async () => {
  const requester = await signUp('Requester');
  const maker = await signUp('Maker');
  const request = await postRequest(requester.call);

  const offer = await maker.call(`/v1/print-requests/${request.id}/offers`, {
    method: 'POST',
    body: json({ price: 21 }),
  });
  await requester.call(`/v1/print-requests/offers/${offer.body.data.id}/accept`, { method: 'POST' });

  const posted = await requester.call('/v1/print-requests/mine');
  assert.ok(posted.body.data.some((r) => r.id === request.id));

  const won = await maker.call('/v1/print-requests/mine?role=maker');
  assert.equal(won.status, 200);
  assert.ok(won.body.data.some((r) => r.id === request.id));
  assert.equal(won.body.data[0].viewer.isAcceptedMaker, true);
});
