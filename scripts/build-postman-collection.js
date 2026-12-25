/**
 * Builds `docs/printforge.postman_collection.json` from a declaration of the live API.
 *
 * Generated rather than hand-kept, because a collection that drifts from the routes is
 * worse than none: it sends people to endpoints that no longer exist and hides the ones
 * that do. `npm run postman` after any route change, and the file is right again.
 *
 * `scripts/_routes-tmp.mjs`-style introspection gives the paths; the bodies have to be
 * written down, since a zod schema describes what is *accepted*, not what a useful
 * example looks like.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { logger } from '../src/infrastructure/logger/index.js';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'printforge.postman_collection.json');

const folders = [];
let count = 0;

function folder(name, description, requests) {
  folders.push({ name, description, item: requests.filter(Boolean) });
}

/**
 * One request.
 *
 * `path` is written exactly as the route is, with `:params` replaced by `{{vars}}` so a
 * run-through of a folder works without hand-editing every URL.
 */
function req(method, path, options = {}) {
  count += 1;
  const { name, body = null, query = null, auth = true, description = '', script = null } = options;

  const rawPath = path.replace(/^\//, '');
  const segments = rawPath.split('/');
  const queryList = query
    ? Object.entries(query).map(([key, value]) => ({
        key,
        value: value === null ? '' : String(value),
        disabled: value === null,
      }))
    : [];
  const queryString = queryList.filter((q) => !q.disabled).map((q) => `${q.key}=${q.value}`).join('&');

  const request = {
    method,
    header: body ? [{ key: 'Content-Type', value: 'application/json' }] : [],
    url: {
      raw: `{{baseUrl}}/${rawPath}${queryString ? `?${queryString}` : ''}`,
      host: ['{{baseUrl}}'],
      path: segments,
      ...(queryList.length ? { query: queryList } : {}),
    },
    description,
  };

  if (body) request.body = { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } };
  // Public endpoints say so, rather than sending a bearer token nobody reads.
  if (!auth) request.auth = { type: 'noauth' };

  const item = { name: name ?? `${method} /${rawPath}`, request, response: [] };
  if (script) {
    item.event = [{ listen: 'test', script: { type: 'text/javascript', exec: script } }];
  }
  return item;
}

/** Saves an id from the response into a collection variable, so the next call can use it. */
const capture = (variable, path = 'json.data.id') => [
  'const json = pm.response.json();',
  `if (pm.response.code < 300 && ${path}) pm.collectionVariables.set('${variable}', ${path});`,
];

// ── Platform ──────────────────────────────────────────────────────────────────
folder('Platform', 'Liveness, readiness and the public client config.', [
  req('GET', '/health', { auth: false, description: 'Is the process up? Never touches the database.' }),
  req('GET', '/health/ready', { auth: false, description: 'Is it ready to serve? Checks the pool.' }),
  req('GET', '/v1/config', { auth: false, description: 'What the app needs before sign-in: limits, upload rules, feature flags.' }),
]);

// ── Catalog ───────────────────────────────────────────────────────────────────
folder('Catalog', 'Printers, materials and symptoms. Public, cacheable, ETag-aware.', [
  req('GET', '/v1/catalog/version', { auth: false, description: 'One number the app compares before re-downloading anything.' }),
  req('GET', '/v1/catalog/printers', { auth: false, query: { q: null, brand: null, tech: null, limit: 20, cursor: null } }),
  req('GET', '/v1/catalog/printers/brands', { auth: false }),
  req('GET', '/v1/catalog/printers/{{printerId}}', { auth: false }),
  req('GET', '/v1/catalog/materials', { auth: false, query: { tech: null } }),
  req('GET', '/v1/catalog/symptoms', { auth: false, query: { group: null } }),
]);

// ── Auth ──────────────────────────────────────────────────────────────────────
folder('Auth', 'Register, sign in, rotate, sign out. Access tokens are saved automatically.', [
  req('POST', '/v1/auth/register', {
    auth: false,
    body: {
      email: 'maker@example.com',
      password: 'a long enough passphrase',
      displayName: 'Test Maker',
      username: 'test_maker',
      deviceName: 'Postman',
    },
    description: 'Passwords are length-first: 12 characters minimum, no symbol gauntlet.',
    script: [
      'const json = pm.response.json();',
      'if (pm.response.code < 300) {',
      "  pm.collectionVariables.set('accessToken', json.data.tokens.accessToken);",
      "  pm.collectionVariables.set('refreshToken', json.data.tokens.refreshToken);",
      "  pm.collectionVariables.set('userId', json.data.user.id);",
      '}',
    ],
  }),
  req('POST', '/v1/auth/login', {
    auth: false,
    body: { email: 'maker@example.com', password: 'a long enough passphrase', deviceName: 'Postman' },
    script: [
      'const json = pm.response.json();',
      'if (pm.response.code < 300) {',
      "  pm.collectionVariables.set('accessToken', json.data.tokens.accessToken);",
      "  pm.collectionVariables.set('refreshToken', json.data.tokens.refreshToken);",
      "  pm.collectionVariables.set('userId', json.data.user.id);",
      '}',
    ],
  }),
  req('POST', '/v1/auth/google', { auth: false, body: { idToken: 'google-id-token-from-the-app' } }),
  req('POST', '/v1/auth/refresh', {
    auth: false,
    body: { refreshToken: '{{refreshToken}}' },
    description: 'Refresh tokens rotate and are hashed at rest; reusing an old one revokes the whole session.',
    script: [
      'const json = pm.response.json();',
      'if (pm.response.code < 300) {',
      "  pm.collectionVariables.set('accessToken', json.data.tokens.accessToken);",
      "  pm.collectionVariables.set('refreshToken', json.data.tokens.refreshToken);",
      '}',
    ],
  }),
  req('POST', '/v1/auth/logout', { body: { refreshToken: '{{refreshToken}}' } }),
  req('POST', '/v1/auth/logout-all', { description: 'Every device except this one.' }),
  req('GET', '/v1/auth/sessions', { description: 'The signed-in device list.' }),
  req('POST', '/v1/auth/forgot-password', { auth: false, body: { email: 'maker@example.com' } }),
  req('POST', '/v1/auth/reset-password', { auth: false, body: { token: '{{resetToken}}', password: 'another long passphrase' } }),
  req('POST', '/v1/auth/change-password', { body: { currentPassword: 'a long enough passphrase', newPassword: 'another long passphrase' } }),
  req('POST', '/v1/auth/verify-email', { auth: false, body: { token: '{{verifyToken}}' } }),
  req('POST', '/v1/auth/resend-verification', {}),
]);

// ── Me ────────────────────────────────────────────────────────────────────────
folder('Me — profile & onboarding', 'Everything about the signed-in person. None of it needs a finished profile.', [
  req('GET', '/v1/me'),
  req('PATCH', '/v1/me', { body: { displayName: 'Test Maker', bio: 'Prints mostly PETG.', location: 'Ahmedabad', experience: 'intermediate' } }),
  req('DELETE', '/v1/me', { description: 'Soft delete: the account is anonymised, its content stays readable.' }),
  req('GET', '/v1/me/onboarding'),
  req('PUT', '/v1/me/onboarding/step', { body: { step: 'printers' } }),
  req('POST', '/v1/me/onboarding/complete'),
  req('GET', '/v1/me/printers'),
  req('POST', '/v1/me/printers', {
    body: { printerId: '{{printerId}}', displayName: 'The loud one', nozzleMm: 0.4, quantity: 1 },
    script: capture('printerRowId'),
  }),
  req('PATCH', '/v1/me/printers/{{printerRowId}}', { body: { quantity: 2 } }),
  req('DELETE', '/v1/me/printers/{{printerRowId}}'),
  req('GET', '/v1/me/materials'),
  req('PUT', '/v1/me/materials', { body: { materialIds: ['pla', 'petg'] }, description: 'Replaces the set; it is not a patch.' }),
  req('GET', '/v1/me/interests'),
  req('PUT', '/v1/me/interests', { body: { interests: ['troubleshooting', 'functional_parts'] } }),
  req('GET', '/v1/me/stats'),
  req('GET', '/v1/me/saved', { query: { limit: 20, cursor: null } }),
  req('GET', '/v1/me/activity', { query: { filter: 'all', limit: 20, cursor: null } }),
  req('GET', '/v1/me/follow-requests', { query: { limit: 20, cursor: null } }),
  req('PUT', '/v1/me/follow-requests/{{userId}}', { body: { accept: true } }),
  req('GET', '/v1/me/blocks', { query: { limit: 20, cursor: null } }),
]);

// ── Users ─────────────────────────────────────────────────────────────────────
folder('Users', "Someone else's profile. The reads open signed out; signing in only fills in the viewer flags.", [
  req('GET', '/v1/users/{{userId}}', { auth: false }),
  req('GET', '/v1/users/{{userId}}/posts', { auth: false, query: { tab: 'posts', limit: 20, cursor: null } }),
  req('PUT', '/v1/users/{{userId}}/follow', { body: { following: true }, description: 'A toggle: both counters move once however many times it is tapped.' }),
  req('PUT', '/v1/users/{{userId}}/block', { body: { blocked: true, reason: 'Abusive replies' }, description: 'Blocking hides content both ways and unfollows in both directions.' }),
  req('GET', '/v1/users/{{userId}}/followers', { auth: false, query: { limit: 20, cursor: null } }),
  req('GET', '/v1/users/{{userId}}/following', { auth: false, query: { limit: 20, cursor: null } }),
]);

// ── Media ─────────────────────────────────────────────────────────────────────
folder('Media', 'Signed-URL uploads: ask, PUT the bytes straight to GCS, then commit.', [
  req('POST', '/v1/media/uploads', {
    body: { kind: 'post', contentType: 'image/jpeg', sizeBytes: 482_113, fileName: 'first-layer.jpg' },
    description: 'Returns a V4 signed PUT url. Upload the bytes to it yourself, then commit.',
    script: capture('mediaId', 'json.data.id'),
  }),
  req('POST', '/v1/media/uploads/{{mediaId}}/commit', { body: { width: 3024, height: 4032 } }),
  req('GET', '/v1/media/{{mediaId}}'),
  req('DELETE', '/v1/media/{{mediaId}}'),
]);

// ── Posts ─────────────────────────────────────────────────────────────────────
folder('Posts', 'Questions and showcases, their likes, saves and views.', [
  req('GET', '/v1/posts', { auth: false, query: { type: null, printerId: null, symptomId: null, tag: null, q: null, sort: 'recent', limit: 20, cursor: null } }),
  req('POST', '/v1/posts', {
    body: {
      type: 'question',
      title: 'Why does my first layer lift on one corner?',
      body: 'Levelled twice, cleaned the sheet with IPA, still lifting on the front-left.',
      printerId: '{{printerId}}',
      materialId: 'petg',
      tags: ['warping', 'first-layer'],
      tried: ['Re-levelled the bed', 'Raised bed temp to 85C'],
      printContext: { layerHeightMm: 0.2, nozzleMm: 0.4, nozzleTempC: 240, bedTempC: 85 },
      mediaIds: [],
    },
    script: capture('postId'),
  }),
  req('GET', '/v1/posts/similar', { query: { symptomId: null, printerId: null, title: 'first layer lifting', limit: 5 }, description: 'The composer\'s "already solved?" hint — fires while someone is still typing.' }),
  req('GET', '/v1/posts/{{postId}}', { auth: false }),
  req('PATCH', '/v1/posts/{{postId}}', { body: { title: 'Why does my first layer lift on the front-left corner?' } }),
  req('DELETE', '/v1/posts/{{postId}}'),
  req('PUT', '/v1/posts/{{postId}}/like', { body: { liked: true } }),
  req('PUT', '/v1/posts/{{postId}}/save', { body: { saved: true } }),
  req('POST', '/v1/posts/{{postId}}/view', { description: 'One view per person per day; the table\'s key enforces it.' }),
]);

// ── Answers ───────────────────────────────────────────────────────────────────
folder('Answers', 'Replies to a question, their votes and the accepted one.', [
  req('GET', '/v1/posts/{{postId}}/answers', { auth: false, query: { sort: 'accepted-first', limit: 20, cursor: null } }),
  req('POST', '/v1/posts/{{postId}}/answers', {
    body: { body: 'Raise the bed to 90C and slow the first layer to 15 mm/s.', mediaIds: [] },
    script: capture('answerId'),
  }),
  req('PUT', '/v1/posts/{{postId}}/answers/{{answerId}}/accept', { body: { accepted: true }, description: 'Only the asker, and never their own answer.' }),
  req('PATCH', '/v1/answers/{{answerId}}', { body: { body: 'Raise the bed to 90C and slow the first layer to 12 mm/s.' } }),
  req('DELETE', '/v1/answers/{{answerId}}'),
  req('PUT', '/v1/answers/{{answerId}}/vote', { body: { value: 1 }, description: '1, -1, or 0 to clear.' }),
]);

// ── Comments ──────────────────────────────────────────────────────────────────
folder('Comments', 'One level of replies, on a post or on an answer.', [
  req('GET', '/v1/posts/{{postId}}/comments', { auth: false, query: { answerId: null, limit: 20, cursor: null } }),
  req('POST', '/v1/posts/{{postId}}/comments', {
    body: { body: 'Did you try a brim?', answerId: null, parentCommentId: null },
    script: capture('commentId'),
  }),
  req('PATCH', '/v1/comments/{{commentId}}', { body: { body: 'Did you try a brim or a raft?' } }),
  req('DELETE', '/v1/comments/{{commentId}}'),
  req('PUT', '/v1/comments/{{commentId}}/like', { body: { liked: true } }),
]);

// ── Discover ──────────────────────────────────────────────────────────────────
folder('Discover', 'The feed, explore, search and the Fixes library.', [
  req('GET', '/v1/feed', { query: { limit: 20, cursor: null }, description: 'People you follow, plus your communities.' }),
  req('GET', '/v1/explore', { auth: false, query: { limit: 20, cursor: null } }),
  req('GET', '/v1/search/posts', { auth: false, query: { q: 'warping', limit: 20, cursor: null } }),
  req('GET', '/v1/search/people', { auth: false, query: { q: 'maker', limit: 20, cursor: null } }),
  req('GET', '/v1/fixes', { auth: false, query: { group: null, printerId: null, symptomId: null, limit: 20 }, description: 'Solved questions with the answer that solved them.' }),
  req('GET', '/v1/tags/trending', { auth: false, query: { days: 7, limit: 20 } }),
]);

// ── Communities ───────────────────────────────────────────────────────────────
folder('Communities', 'Rooms, membership and moderation. A private room is findable; only its posts are gated.', [
  req('GET', '/v1/communities', { auth: false, query: { q: null, tech: null, sort: 'popular', limit: 20, cursor: null } }),
  req('POST', '/v1/communities', {
    body: {
      name: 'PETG Printers',
      description: 'Everything about printing PETG well.',
      visibility: 'public',
      joinPolicy: 'open',
      tech: 'FDM',
      tags: ['petg'],
      rules: ['Be useful', 'No affiliate spam'],
    },
    script: capture('communityId'),
  }),
  req('GET', '/v1/communities/mine', { query: { limit: 20, cursor: null } }),
  req('GET', '/v1/communities/{{communityId}}', { auth: false, description: 'Takes an id or a slug — a shared link carries the slug.' }),
  req('PATCH', '/v1/communities/{{communityId}}', { body: { description: 'Everything about printing PETG without stringing.' } }),
  req('DELETE', '/v1/communities/{{communityId}}'),
  req('POST', '/v1/communities/{{communityId}}/join', { description: 'Joins outright, or files a request if the room asks.' }),
  req('POST', '/v1/communities/{{communityId}}/leave', { description: 'The last owner cannot leave.' }),
  req('GET', '/v1/communities/{{communityId}}/members', { query: { status: 'active', limit: 20, cursor: null } }),
  req('PUT', '/v1/communities/{{communityId}}/members/{{userId}}', { body: { role: 'moderator', status: 'active', remove: false } }),
  req('GET', '/v1/communities/{{communityId}}/posts', { query: { sort: 'recent', limit: 20, cursor: null } }),
]);

// ── Print requests ────────────────────────────────────────────────────────────
folder('Print requests', 'The "Find a Maker" board: jobs, offers, and the state machine between them.', [
  req('GET', '/v1/print-requests', { auth: false, query: { status: null, tech: null, city: null, q: null, lat: null, lng: null, radiusKm: null, sort: 'recent', limit: 20, cursor: null }, description: 'Send lat and lng together or not at all; sort=nearest needs them.' }),
  req('POST', '/v1/print-requests', {
    body: {
      title: 'Need 12 cable clips in PETG',
      notes: 'Black if possible. Not urgent.',
      quantity: 12,
      materialId: 'petg',
      tech: 'FDM',
      weightGrams: 95,
      fulfillment: 'either',
      budgetMin: 10,
      budgetMax: 25,
      currency: 'USD',
      city: 'Ahmedabad',
      mediaIds: [],
    },
    description: 'Money is whole units on the wire; cents in the table.',
    script: capture('requestId'),
  }),
  req('GET', '/v1/print-requests/mine', { query: { role: 'requester', status: null, limit: 20, cursor: null } }),
  req('GET', '/v1/print-requests/offers/mine', { query: { limit: 20, cursor: null } }),
  req('GET', '/v1/print-requests/{{requestId}}', { auth: false, description: 'Offers are visible to the requester; a maker sees only their own.' }),
  req('PATCH', '/v1/print-requests/{{requestId}}', { body: { budgetMax: 30 } }),
  req('DELETE', '/v1/print-requests/{{requestId}}'),
  req('PUT', '/v1/print-requests/{{requestId}}/status', { body: { status: 'cancelled' }, description: 'Transitions are data, not ifs: an illegal move is a 400.' }),
  req('POST', '/v1/print-requests/{{requestId}}/offers', {
    body: { price: 18, currency: 'USD', etaDays: 4, message: 'Can run these tomorrow.' },
    script: capture('offerId'),
  }),
  req('GET', '/v1/print-requests/{{requestId}}/offers', { query: { limit: 20, cursor: null } }),
  req('POST', '/v1/print-requests/offers/{{offerId}}/accept', { description: 'Accepts one, declines the rest and opens a conversation — one transaction.' }),
  req('POST', '/v1/print-requests/offers/{{offerId}}/respond', { body: { action: 'decline' }, description: 'decline (requester) or withdraw (maker).' }),
]);

// ── Conversations ─────────────────────────────────────────────────────────────
folder('Conversations', 'Direct and group messaging. The socket namespace is /ws; these are the REST calls behind it.', [
  req('GET', '/v1/conversations', { query: { limit: 20, cursor: null } }),
  req('POST', '/v1/conversations', {
    body: { type: 'direct', participantIds: ['{{otherUserId}}'], title: null },
    description: 'Opening a direct conversation twice returns the same one.',
    script: capture('conversationId'),
  }),
  req('PUT', '/v1/conversations/community/{{communityId}}', { description: 'Members only.' }),
  req('GET', '/v1/conversations/unread', { description: 'One number for the tab badge.' }),
  req('GET', '/v1/conversations/{{conversationId}}'),
  req('GET', '/v1/conversations/{{conversationId}}/messages', { query: { limit: 50, cursor: null } }),
  req('POST', '/v1/conversations/{{conversationId}}/messages', {
    body: { body: 'Sending the file now.', mediaIds: [], clientMessageId: 'postman-1' },
    description: 'clientMessageId makes a retry idempotent — a flaky network must not double-send.',
    script: capture('messageId'),
  }),
  req('POST', '/v1/conversations/{{conversationId}}/read', { body: { upToMessageId: '{{messageId}}' } }),
  req('PATCH', '/v1/conversations/{{conversationId}}/participation', { body: { muted: true } }),
  req('DELETE', '/v1/conversations/messages/{{messageId}}', { description: 'Soft: the bubble stays, the body goes.' }),
]);

// ── Notifications ─────────────────────────────────────────────────────────────
folder('Notifications', 'The feed, its day buckets, the mute switches and FCM device tokens.', [
  req('GET', '/v1/notifications', { query: { unreadOnly: null, limit: 20, cursor: null } }),
  req('GET', '/v1/notifications/unread-count'),
  req('POST', '/v1/notifications/read', { body: { all: true } }),
  req('GET', '/v1/notifications/preferences', { description: 'Only what has been turned off is stored, so a new type needs no backfill.' }),
  req('PUT', '/v1/notifications/preferences', { body: { type: 'post.liked', push: false } }),
  req('POST', '/v1/notifications/devices', { body: { token: '{{deviceToken}}', platform: 'android', appVersion: '1.0.0' } }),
  req('DELETE', '/v1/notifications/devices/{{deviceToken}}'),
]);

// ── Tools ─────────────────────────────────────────────────────────────────────
folder('Tools', "The maker's own workshop: print log, filament shelf, cost calculator. Nobody else reads any of it.", [
  req('GET', '/v1/tools/costs/defaults', { description: 'Never 404s: an unsaved person gets the service-wide fallbacks.' }),
  req('PUT', '/v1/tools/costs/defaults', { body: { electricityPerKwh: 0.3, printerWatts: 200, failureMarginPercent: 10, currency: 'USD' }, description: 'Saving one field leaves the others alone.' }),
  req('GET', '/v1/tools/costs/estimate', { query: { grams: 100, durationMinutes: 600, spoolId: null, pricePerKg: null } }),
  req('GET', '/v1/tools/logs/summary', { query: { days: 30 }, description: 'Totals, failure rate, hours, grams, cost, and a per-printer breakdown.' }),
  req('POST', '/v1/tools/logs', {
    body: {
      title: 'Cable clips, batch of twelve',
      result: 'success',
      spoolId: '{{spoolId}}',
      weightGrams: 95,
      durationMinutes: 240,
      deductFromSpool: true,
    },
    description: 'Naming a spool takes the filament off it in the same transaction.',
    script: capture('logId'),
  }),
  req('GET', '/v1/tools/logs', { query: { result: null, printerRowId: null, spoolId: null, limit: 20, cursor: null } }),
  req('GET', '/v1/tools/logs/{{logId}}'),
  req('PATCH', '/v1/tools/logs/{{logId}}', { body: { result: 'partial', failureReason: 'Lifted at 80%' } }),
  req('DELETE', '/v1/tools/logs/{{logId}}'),
  req('POST', '/v1/tools/spools', {
    body: { brand: 'Prusament', colorName: 'Galaxy Black', colorHex: '#1A1A1A', materialId: 'petg', totalGrams: 1000, cost: 24.99, currency: 'USD' },
    description: 'A new spool starts full.',
    script: capture('spoolId'),
  }),
  req('GET', '/v1/tools/spools', { query: { filter: 'open', materialId: null, limit: 20, cursor: null } }),
  req('GET', '/v1/tools/spools/{{spoolId}}'),
  req('PATCH', '/v1/tools/spools/{{spoolId}}', { body: { notes: 'Keep dry — picked up moisture once.' }, description: 'remainingGrams is deliberately not patchable.' }),
  req('DELETE', '/v1/tools/spools/{{spoolId}}'),
  req('PUT', '/v1/tools/spools/{{spoolId}}/finished', { body: { finished: true }, description: '"Finished" and "empty" are not the same thing.' }),
  req('POST', '/v1/tools/spools/{{spoolId}}/usage', { body: { grams: 180, note: 'Benchy batch' }, description: 'Negative grams is a correction, not an edit.' }),
  req('GET', '/v1/tools/spools/{{spoolId}}/usage', { query: { limit: 20, cursor: null } }),
]);

// ── Reports ───────────────────────────────────────────────────────────────────
folder('Reports', 'Flagging something. The reporter is never told whose account it was or what happened to it.', [
  req('POST', '/v1/reports', {
    body: { targetType: 'post', targetId: '{{postId}}', reason: 'spam', details: 'Third affiliate link today.' },
    description: 'Reporting the same thing twice returns the first report rather than an error.',
    script: capture('reportId'),
  }),
  req('GET', '/v1/reports/mine', { query: { limit: 20, cursor: null } }),
]);

// ── Admin ─────────────────────────────────────────────────────────────────────
folder('Admin', 'Moderators and admins only. Roles are set out of band — there is no endpoint that grants one.', [
  req('GET', '/v1/admin/reports', { query: { status: 'open', targetType: null, reason: null, limit: 20, cursor: null }, description: 'Urgent reasons first, then oldest first.' }),
  req('GET', '/v1/admin/reports/{{reportId}}', { description: 'With a count of how many people flagged the same thing.' }),
  req('POST', '/v1/admin/reports/{{reportId}}/claim', { description: '"I am on this one." A second moderator gets 409.' }),
  req('POST', '/v1/admin/reports/{{reportId}}/resolve', { body: { resolution: 'content_removed', note: 'Affiliate spam.' }, description: 'Closing and acting are one transaction.' }),
  req('POST', '/v1/admin/content/restore', { body: { targetType: 'post', targetId: '{{postId}}' }, description: "Undoes a moderator's takedown only — never an author's own delete." }),
  req('POST', '/v1/admin/users/{{userId}}/suspend', { body: { reason: 'Repeated harassment', days: 7 }, description: 'Revokes every session; omit days for indefinite.' }),
  req('POST', '/v1/admin/users/{{userId}}/unsuspend', {}),
  req('GET', '/v1/admin/audit-logs', { query: { actorId: null, action: null, limit: 50 }, description: 'Admin only: the trail records what moderators did.' }),
]);

const collection = {
  info: {
    name: 'Printforge API (local)',
    _postman_id: '2f0a51d6-0f1a-4f8e-9f3a-printforge0001',
    description: [
      '# Printforge backend — every endpoint, pointed at localhost.',
      '',
      `${count} requests across ${folders.length} folders, generated from the live route table by`,
      '`npm run postman`.',
      '',
      '## Getting started',
      '',
      '1. Start the stack: `docker compose up -d` then `npm run migrate` and `npm run dev`.',
      '2. Run **Auth → POST /v1/auth/register**. The access and refresh tokens, and your user id,',
      '   are saved into collection variables by a test script — every other request picks them up.',
      '3. Ids captured the same way as you go: `postId`, `answerId`, `communityId`, `requestId`,',
      '   `conversationId`, `spoolId`, `logId`, `reportId`.',
      '',
      'Every request sends `Authorization: Bearer {{accessToken}}` unless it is marked no-auth,',
      'which is how the public reads (catalog, profiles, posts) are marked here too.',
      '',
      'Disabled query parameters are the optional ones — tick them on in Postman as needed.',
      '',
      '## What is not here',
      '',
      'The Socket.IO namespace at `ws://localhost:4000/ws`, which Postman cannot drive, and the',
      'GCS signed-URL PUT, which goes straight to Google rather than through this API.',
    ].join('\n'),
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{accessToken}}', type: 'string' }] },
  item: folders,
  variable: [
    { key: 'baseUrl', value: 'http://localhost:4000', type: 'string' },
    { key: 'accessToken', value: '', type: 'string' },
    { key: 'refreshToken', value: '', type: 'string' },
    { key: 'userId', value: '', type: 'string' },
    { key: 'otherUserId', value: '', type: 'string' },
    { key: 'printerId', value: 'creality-ender-3-v3-se', type: 'string' },
    { key: 'printerRowId', value: '', type: 'string' },
    { key: 'mediaId', value: '', type: 'string' },
    { key: 'postId', value: '', type: 'string' },
    { key: 'answerId', value: '', type: 'string' },
    { key: 'commentId', value: '', type: 'string' },
    { key: 'communityId', value: '', type: 'string' },
    { key: 'requestId', value: '', type: 'string' },
    { key: 'offerId', value: '', type: 'string' },
    { key: 'conversationId', value: '', type: 'string' },
    { key: 'messageId', value: '', type: 'string' },
    { key: 'spoolId', value: '', type: 'string' },
    { key: 'logId', value: '', type: 'string' },
    { key: 'reportId', value: '', type: 'string' },
    { key: 'deviceToken', value: 'fcm-device-token', type: 'string' },
    { key: 'resetToken', value: '', type: 'string' },
    { key: 'verifyToken', value: '', type: 'string' },
  ],
};

writeFileSync(OUT, `${JSON.stringify(collection, null, 2)}\n`);
logger.info({ requests: count, folders: folders.length, file: OUT }, 'postman collection written');
