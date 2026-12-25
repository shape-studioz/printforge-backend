# Printforge API — v1

Base URL: `https://api.printforge.app/v1` (dev: `http://localhost:4000/v1`)

## Conventions

- **Auth**: `Authorization: Bearer <accessToken>`. Access token 15 min, refresh token 30 d,
  rotated on every use (reuse of an old refresh token revokes the whole family).
- **Envelope**: success `{ "data": …, "meta": … }`; failure
  `{ "error": { "code": "POST_NOT_FOUND", "message": "…", "details": [...], "requestId": "…" } }`.
- **Paging**: cursor-based. `?limit=20&cursor=<opaque>` → `meta.nextCursor` (null at the end).
  Opaque cursor encodes `(sortValue, id)` so it is stable under inserts.
- **Idempotency**: all `POST` that create content accept `Idempotency-Key`; a repeat within
  24 h returns the original result instead of a duplicate.
- **Time**: every timestamp is ISO-8601 UTC (`2026-12-12T11:04:00.000Z`). The client formats
  "2 h ago" — the server never sends display strings.
- **IDs**: UUID v4 strings, server-generated. Catalog ids (`bambu-lab-a1`, `pla`,
  `warping`) stay human-readable slugs.
- **Viewer state**: any object the signed-in user can act on carries `viewer`
  (`{ "liked": true, "saved": false, "following": false, "isAuthor": false }`).

## 0. Platform

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | liveness, no auth |
| GET | `/health/ready` | DB + GCS reachability |
| GET | `/v1/config` | min supported app version, feature flags, upload limits |

## 1. Auth — `/v1/auth`

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/register` | `email, password, displayName, mobile?` | `user, tokens` |
| POST | `/login` | `email, password` | `user, tokens` |
| POST | `/google` | `idToken` | `user, tokens, isNewUser` |
| POST | `/refresh` | `refreshToken` | `tokens` |
| POST | `/logout` | `refreshToken` | `204` |
| POST | `/logout-all` | — | revokes every session |
| POST | `/forgot-password` | `email` | always `204` (no account enumeration) |
| POST | `/reset-password` | `token, password` | `204`, revokes all sessions |
| POST | `/verify-email` | `token` | `204` |
| POST | `/resend-verification` | — | `204`, rate limited |
| POST | `/change-password` | `currentPassword, newPassword` | `204` |

Rate limits: `/login` and `/forgot-password` 5/min per IP **and** per email;
`/register` 10/h per IP.

## 2. Me & onboarding — `/v1/me`

| Method | Path | Notes |
|---|---|---|
| GET | `/` | profile + stats + onboarding state. The one call the splash screen makes |
| PATCH | `/` | `displayName, username, bio, location, mobile, gender, photoMediaId, userType, experience` |
| GET | `/onboarding` | `{ step, completed }` — mirrors `OnboardingStep` |
| PUT | `/onboarding/step` | `{ step }` — resumable signup |
| POST | `/onboarding/complete` | validates required steps, flips `onboarding_completed_at` |
| DELETE | `/` | soft-deletes the account, revokes sessions, queues purge |
| GET | `/printers` | owned machines |
| POST | `/printers` | `{ printerId, nozzleMm?, quantity? }` → row |
| PATCH | `/printers/:rowId` | `{ quantity, nozzleMm, displayName }` |
| DELETE | `/printers/:rowId` | |
| PUT | `/materials` | `{ materialIds: [] }` — whole-set replace, matches the chip UI |
| PUT | `/interests` | `{ interests: [] }` |
| GET | `/stats` | questions, answers, showcases, accepted, prints, followers, following |
| GET | `/activity` | my posts/answers/comments, `?filter=all\|posts\|answers\|comments` |
| GET | `/saved` | saved posts |
| GET | `/feed` | personalised home feed |

## 3. Catalog — `/v1/catalog` (public, cacheable)

| Method | Path | Notes |
|---|---|---|
| GET | `/version` | `{ printers: 7, materials: 3, symptoms: 2 }` — cheap poll |
| GET | `/printers` | `?q=&brand=&tech=&limit=&cursor=`, `ETag` + `304` |
| GET | `/printers/:id` | |
| GET | `/materials` | `?tech=FFF` |
| GET | `/symptoms` | grouped by taxonomy group |

These replace the bundled CSVs as the source of truth; the CSVs stay in the APK as an
offline fallback and as the seed input.

## 4. Media — `/v1/media`

Direct-to-GCS, three steps. Bytes never touch the API.

| Method | Path | Notes |
|---|---|---|
| POST | `/uploads` | `{ contentType, sizeBytes, kind: post\|avatar\|request\|message }` → `{ mediaId, uploadUrl, headers, expiresAt }` (V4 signed PUT, 15 min) |
| POST | `/uploads/:mediaId/commit` | client calls after the PUT succeeds; server verifies object exists, size and content-type, reads dimensions, marks `committed` |
| DELETE | `/:mediaId` | owner only, before or after commit |
| GET | `/:mediaId` | metadata + a read URL (public bucket → CDN URL; private → signed GET) |

Limits: image ≤ 10 MB (`image/jpeg|png|webp|heic`), video ≤ 100 MB (`video/mp4`),
max 6 per post. Uncommitted assets older than 24 h are deleted by a cron.

## 5. Posts, feed & discovery — `/v1/posts` ✅ shipped

A toggle is a `PUT` with a boolean, not a `POST`/`DELETE` pair: setting a like to a
value is idempotent, so a retry after a dropped response cannot turn it back off.

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/posts` | `?type=question\|showcase&status=open\|solved&printerId=&symptomId=&materialId=&tag=&communityId=&authorId=&q=&sort=recent\|top&limit=&cursor=` — one endpoint behind Home, both Explore tabs and search |
| POST | `/v1/posts` | `type, title, body?, printerId?, materialId?, symptomId?, communityId?, printContext{}, tags[], tried[], mediaIds[], visibility?`. `visibility` is `public` (default), `followers` or `private` (only the author); a private account narrows `public` to its followers. Tags are normalised server-side (`"Bed Adhesion!"` → `bed-adhesion`) and de-duplicated |
| GET | `/v1/posts/:postId` | post + author + catalog labels + media + `viewer{liked,saved,isAuthor}`; readable signed out. **404** when the viewer may not see it, including through its answers, comments, likes and saves |
| PATCH | `/v1/posts/:postId` | author only; past 15 minutes the response carries `editedAt` |
| DELETE | `/v1/posts/:postId` | author, moderator or admin; soft delete, counters and media released |
| PUT | `/v1/posts/:postId/like` | `{ liked }` → `{ postId, liked, likes }` |
| PUT | `/v1/posts/:postId/save` | `{ saved }` → `{ postId, saved, saves }` |
| POST | `/v1/posts/:postId/view` | 204; deduped per viewer per day |
| GET | `/v1/posts/similar` | `?symptomId=&printerId=&materialId=&title=&limit=` — the composer's live "already solved?" hint. Declared before `/:postId`, so the word is never read as an id |
| GET | `/v1/feed` | signed in; who you follow, machines you own, your own posts, with a sensible fallback while you follow nobody |
| GET | `/v1/explore` | same filters as `/v1/posts` |
| GET | `/v1/search/posts` | same, with `?q=` full-text over title and body |
| GET | `/v1/search/people` | `?q=` — prefix matches first, then followers; blocked people hidden both ways |
| GET | `/v1/fixes` | `?group=&printerId=&symptomId=&limit=` — solved questions with the answer that solved them |
| GET | `/v1/tags/trending` | `?days=&limit=` |
| GET | `/v1/me/saved` | your saved posts — private, and served from nowhere else |
| GET | `/v1/me/activity` | `?filter=all\|posts\|answers\|comments` |

## 6. Answers — `/v1/posts/:postId/answers`, `/v1/answers/:answerId` ✅ shipped

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/posts/:postId/answers` | `?sort=accepted-first\|votes\|recent` |
| POST | `/v1/posts/:postId/answers` | `{ body, mediaIds[] }`; questions only — a showcase takes comments |
| PATCH | `/v1/answers/:answerId` | author only |
| DELETE | `/v1/answers/:answerId` | author or moderator; if it was accepted, the thread reopens and the credit is returned |
| PUT | `/v1/answers/:answerId/vote` | `{ value: 1 \| -1 \| 0 }` → `{ votes }`. The counter moves by `new − previous`, so switching an up-vote to a down-vote is a change of two. You cannot vote on your own |
| PUT | `/v1/posts/:postId/answers/:answerId/accept` | `{ accepted }`. **The asker only, and never their own answer** — 403 `CANNOT_ACCEPT_OWN_ANSWER`. Setting `false` un-accepts: a thread is badged, never closed |

## 7. Comments — `/v1/posts/:postId/comments`, `/v1/comments/:commentId` ✅ shipped

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/posts/:postId/comments` | `?answerId=` to scope to one answer; oldest first, paging forward |
| POST | `/v1/posts/:postId/comments` | `{ body, answerId?, parentCommentId? }`. One level of reply — a deeper one is 400 `COMMENT_TOO_DEEP` |
| PATCH | `/v1/comments/:commentId` | author only |
| DELETE | `/v1/comments/:commentId` | author or moderator; replies are left in place rather than cascaded away |
| PUT | `/v1/comments/:commentId/like` | `{ liked }` → `{ likes }` |

## 8. Users — `/v1/users` ✅ shipped

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/users/:id` | public profile + stats + `isPrivate` + `viewer{isSelf, following, requested, blocked, canView}`; 404 if they blocked you. `canView: false` hides location and machines |
| GET | `/v1/users/:id/posts` | `?tab=posts\|answers\|prints` — `saved` is deliberately unreachable here |
| PUT | `/v1/users/:id/follow` | `{ following }` → `{ userId, following, requested, followers }`; both counters move once, however many times it is tapped. A private account answers `requested: true`; `following: false` also withdraws a request |
| GET | `/v1/me/follow-requests` | who is waiting to follow you, newest first |
| PUT | `/v1/me/follow-requests/:id` | `{ accept }`, where `:id` is the person asking. A decline tells nobody. Setting `isPrivate: false` on `PATCH /v1/me` accepts everyone waiting |
| GET | `/v1/users/:id/followers`, `/v1/users/:id/following` | cards with the viewer's own follow state; 403 `PROFILE_PRIVATE` when the account is private and you do not follow it |
| PUT | `/v1/users/:id/block` | `{ blocked, reason? }` — a toggle like follow; blocking also unfollows in **both** directions, drops waiting requests, and stops direct messages (403 `USER_BLOCKED`) |

## 9. Communities — `/v1/communities` ✅ shipped

A community is findable even when it is private; only its **posts** are gated. A room
nobody can discover is a room nobody joins.

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/communities` | `?q=&tech=&printerId=&sort=popular\|recent&limit=&cursor=` — the directory, full-text over name and description |
| POST | `/v1/communities` | `{ name, slug?, description, visibility, joinPolicy, tech?, printerId?, tags[], rules[] }`. The slug is derived from the name when omitted, and **never changes** afterwards. Every community carries `counts{members, posts, online}`; online is active members seen in the last two minutes |
| GET | `/v1/communities/mine` | the rooms you are in, most recently joined first |
| GET | `/v1/communities/:idOrSlug` | by id or by slug — a shared link carries the slug. Always readable, so the header can offer a join button |
| PATCH | `/v1/communities/:communityId` | staff only; the slug is not in the patch |
| DELETE | `/v1/communities/:communityId` | owner or platform admin; soft delete. Posts written in it survive and return to the global feed |
| POST | `/v1/communities/:communityId/join` | an `open` room admits you, a `request` room queues you → `{ status, members }`. A banned person gets 403 `COMMUNITY_BANNED` |
| POST | `/v1/communities/:communityId/leave` | refused with 400 `LAST_OWNER_CANNOT_LEAVE` while you are the only owner |
| GET | `/v1/communities/:communityId/members` | `?status=active\|pending\|banned` — anything but `active` is staff-only, so a rejection is never public. Owners and moderators sort first |
| PUT | `/v1/communities/:communityId/members/:userId` | `{ role?, status?, remove? }` — approve, reject, promote, demote, ban, remove. Only an owner may act on an owner or appoint one |
| GET | `/v1/communities/:communityId/posts` | the room's feed; 403 `COMMUNITY_PRIVATE` rather than an empty list, so the client can say "join to see the posts" |

Posting into a community you have not joined is 403 `NOT_COMMUNITY_MEMBER`, checked
when the post is created.

## 10. Print requests ("Find a Maker") — `/v1/print-requests` ✅ shipped

Money crosses the wire in **whole units with its currency** — `{ "amount": 18.75,
"currency": "USD" }` — and is stored as integer cents. A bare minor-unit number gets
rendered as $1,250 exactly once, in front of someone's customer.

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/print-requests` | `?status=&materialId=&tech=&fulfillment=&city=&q=&lat=&lng=&radiusKm=&sort=recent\|deadline\|budget\|nearest` — readable signed out. Cards carry the **city, never the coordinates** |
| POST | `/v1/print-requests` | `title, notes, quantity, materialId?, filamentBrand?, colorName?, tech?, weightGrams?, estTimeHours?, deadline?, fulfillment, budgetMin?, budgetMax?, currency, city?, lat?+lng?, mediaIds[]` |
| GET | `/v1/print-requests/mine` | `?role=requester\|maker` — jobs I posted, or jobs I won |
| GET | `/v1/print-requests/:requestId` | the requester gets `offers`; a maker gets `myOffer` and nothing else |
| PATCH | `/v1/print-requests/:requestId` | requester, while still taking offers. Once a maker is accepted: 400 `REQUEST_CLOSED` |
| DELETE | `/v1/print-requests/:requestId` | cancel — declines every pending offer in the same transaction |
| PUT | `/v1/print-requests/:requestId/status` | `{ status }`, guarded by the ladder below |
| POST | `/v1/print-requests/:requestId/offers` | `{ price, currency?, etaDays?, message }`. One live offer per maker: a second is 409 `OFFER_ALREADY_MADE`, your own job is 403 `CANNOT_OFFER_OWN_REQUEST`. The first offer moves the job to `in_discussion` |
| GET | `/v1/print-requests/:requestId/offers` | **requester only** — cheapest first. A maker reading the other bids would undercut them |
| GET | `/v1/print-requests/offers/mine` | a maker's own bids, each carrying the job |
| POST | `/v1/print-requests/offers/:offerId/accept` | requester; accepts one, declines the rest, records the maker, moves to `accepted` |
| POST | `/v1/print-requests/offers/:offerId/respond` | `{ action: "decline" \| "withdraw" }` — decline is the requester's, withdraw is the maker's. The row is kept, not deleted |

Status ladder: `open → in_discussion → accepted → in_progress → completed`, with
`cancelled` reachable from anything before `completed`, and `in_discussion → open`
to put a job back on the shelf. A maker may start and finish; only the requester may
cancel, re-open or accept. Completing a job bumps the maker's `prints` stat — that
number means finished work, not uploads.

## 11. Messaging — `/v1/conversations` ✅ shipped

Every route needs an account, and a non-participant gets **404, never 403**: confirming
that a conversation exists is itself information about who is talking to whom.

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/conversations` | the inbox, most recent activity first, each row with `counts.unread`, the last message and the other participants |
| POST | `/v1/conversations` | `{ type, participantIds[], title?, communityId?, printRequestId? }`. A direct conversation is **deduplicated** — messaging the same person twice returns the same thread, from either side |
| PUT | `/v1/conversations/community/:communityId` | open the community's one chat room, joining it. Members only (403 `NOT_COMMUNITY_MEMBER`). Leaving, removal or a ban ends it. Room messages are not pushed, and people you blocked are hidden |
| GET | `/v1/conversations/unread` | the badge: unread across every conversation |
| GET | `/v1/conversations/:conversationId` | metadata + participants |
| GET | `/v1/conversations/:conversationId/messages` | `?limit=&cursor=` — **newest first**: a chat opens at the bottom and scrolls up |
| POST | `/v1/conversations/:conversationId/messages` | `{ body, mediaIds[], clientMessageId }`. `clientMessageId` makes a retry idempotent: the same bubble comes back rather than a second message |
| POST | `/v1/conversations/:conversationId/read` | `{ upToMessageId? }` — the marker only ever moves forward |
| PATCH | `/v1/conversations/:conversationId/participation` | `{ muted?, leave? }`. Leaving sets `left_at`; messaging again puts you back |
| DELETE | `/v1/conversations/messages/:messageId` | sender only; soft delete, body blanked, the row stays as a tombstone |

Accepting a print-request offer opens the thread for that job automatically, and the
response carries its `conversationId`.

### Socket.IO — path `/ws`

Auth is the access token in the handshake (`auth.token`, or an `Authorization`
header); a bad or missing token fails with a bare `UNAUTHENTICATED`.

| Direction | Event | Notes |
|---|---|---|
| → | `conversation:join` / `conversation:leave` | acked; joining runs the same membership check the REST path does |
| → | `typing` | `{ conversationId, typing }` — never written to the database: it is worthless a second later |
| ← | `message:new` | the saved message, **with no `viewer` block** — one payload reaches several people |
| ← | `message:read`, `message:deleted`, `typing` | in the conversation room |
| ← | `conversation:updated` | to `user:<id>`, so an inbox badge moves even when that thread is not open |
| ← | `notification:new` | phase 9 |

Every emit is fire-and-forget: a realtime push that fails never fails the write that
caused it. Until a server is attached — in tests, in a worker — the whole port is a
no-op, and nothing in the application layer notices.

## 12. Notifications — `/v1/notifications` ✅ shipped

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/notifications` | `?unreadOnly=true&limit=&cursor=`. Each item carries a server-computed `bucket` (`today` / `this_week` / `earlier`), the composed `title` and `body`, the actor, and `actorCount` |
| GET | `/v1/notifications/unread-count` | the tab badge |
| POST | `/v1/notifications/read` | `{ ids[] }` or `{ all: true }` — scoped to the caller in the SQL itself |
| GET | `/v1/notifications/preferences` | every type, with its two switches; everything is on until turned off |
| PUT | `/v1/notifications/preferences` | `{ type, inApp?, push? }` |
| POST | `/v1/notifications/devices` | `{ token, platform, appVersion?, locale? }` — FCM registration. The token is the key, so signing in on a phone **moves** the row |
| DELETE | `/v1/notifications/devices/:token` | on sign-out |

What is notified: an answer on your question, your answer accepted, a comment on your
post, a reply to your comment, a like, a new follower, a message, an offer on your job,
your offer accepted or declined, a job's status moving, a community join request and
its approval.

Three rules hold everywhere: nobody is notified about their own action; a muted type is
not written at all; and a notification that cannot be written never fails the thing
that caused it.

`post.liked`, `user.followed` and `comment.received` **collapse** — a second one within
six hours folds into the unread line rather than adding a row, so a burst is one
interruption. A line already read is never reopened.

A message pushes but writes no feed row: the conversation list is already that feed,
and a second copy would mean clearing the same thing twice.

### Push

FCM HTTP v1, through `google-auth-library` rather than `firebase-admin` — the whole
need is an OAuth token and one POST per device. Unconfigured (`FCM_PROJECT_ID` unset),
a console adapter runs and the fan-out takes exactly the path it will in production.
A token FCM reports as `UNREGISTERED` is retired; anything else costs it one strike of
five.

## 13. Tools — `/v1/tools` ✅ shipped

The maker's own workshop. Nothing here is read by anyone else: every row is scoped to
the signed-in person, and a stranger asking for one gets a 404 rather than a 403.

**Print log**

| Method | Path | Notes |
|---|---|---|
| POST | `/logs` | `{ title, result, failureReason?, printerRowId?, materialId?, spoolId?, weightGrams?, durationMinutes?, layerHeightMm?, nozzleMm?, materialCost?, electricityCost?, otherCost?, printedAt?, deductFromSpool=true }` |
| GET | `/logs` | `?result=&printerRowId=&spoolId=&limit=&cursor=` |
| GET | `/logs/summary` | `?days=30` — totals, failure rate, hours, grams, cost, and a per-printer breakdown |
| GET | `/logs/:logId` | |
| PATCH | `/logs/:logId` | |
| DELETE | `/logs/:logId` | soft |

Costs are worked out server-side from the person's settings and the named spool unless
they type their own; whatever is stored is stored, so a year-old log still shows what it
cost *then*. A log that names a spool and a weight takes the filament off that spool in
the same transaction, and writes the usage row that explains it. Send
`deductFromSpool: false` for a print already accounted for by hand.

`failureReason` is only valid on `partial` or `failed`; anything else is a 422.

**Filament shelf**

| Method | Path | Notes |
|---|---|---|
| POST | `/spools` | `{ totalGrams, remainingGrams?, materialId?, brand?, colorName?, colorHex?, diameterMm?, cost?, purchasedAt?, openedAt?, notes? }` — a new spool starts full |
| GET | `/spools` | `?filter=all\|open\|finished&materialId=&limit=&cursor=` |
| GET | `/spools/:spoolId` | |
| PATCH | `/spools/:spoolId` | everything except `remainingGrams` |
| DELETE | `/spools/:spoolId` | soft |
| PUT | `/spools/:spoolId/finished` | `{ finished: true\|false }` — "finished" and "empty" are not the same thing |
| POST | `/spools/:spoolId/usage` | `{ grams, printLogId?, note? }` |
| GET | `/spools/:spoolId/usage` | the ledger, newest first |

`remainingGrams` is deliberately not patchable. Grams move only through a usage row, so
the shelf and the ledger cannot drift apart; a correction is a **negative** `grams`,
which keeps both the mistake and the fix visible. Going below empty is a 400
`SPOOL_INSUFFICIENT` with the real remaining figure in the message; putting back more
than the spool held is `SPOOL_OVERFILL`.

**Cost calculator**

| Method | Path | Notes |
|---|---|---|
| GET | `/costs/defaults` | never 404s — an unsaved person gets the service-wide fallbacks with `isDefault: true` |
| PUT | `/costs/defaults` | `{ electricityPerKwh?, printerWatts?, machineHourly?, labourHourly?, failureMarginPercent?, currency? }`, each optional |
| GET | `/costs/estimate` | `?grams=&durationMinutes=&spoolId=\|pricePerKg=&currency=` |

Money is whole currency units on the wire (`{ amount, currency }`) and integer minor
units in the table, as everywhere else. Saving one setting leaves the other five alone.
The estimate runs the same function the log writer runs, so a quote and the saved log
can never disagree.

## 14. Trust & safety — `/v1/reports`, `/v1/me/blocks`, `/v1/admin` ✅ shipped

**Anyone signed in**

| Method | Path | Notes |
|---|---|---|
| POST | `/v1/reports` | `{ targetType, targetId, reason, details? }` — targets: post, answer, comment, user, community, print_request, message |
| GET | `/v1/reports/mine` | what you reported and whether it was handled — never the outcome, and never whose account it was |
| PUT | `/v1/users/:id/block` | `{ blocked, reason? }` |
| GET | `/v1/me/blocks` | |

Reporting the same thing twice returns the first report rather than an error: the
person tapping again is worried nothing happened, not attacking the queue. Reporting
your own content is a 403 `REPORT_SELF` — it is noise in a list a human reads.

The owner of a reported item is resolved server-side, never taken from the client,
because it decides whether the report is a self-report and whose account a suspension
would land on.

**Moderators and admins — `/v1/admin`**

| Method | Path | Notes |
|---|---|---|
| GET | `/reports` | `?status=&targetType=&reason=&limit=&cursor=` — urgent reasons first, then oldest first |
| GET | `/reports/:reportId` | with a count of how many people flagged the same thing |
| POST | `/reports/:reportId/claim` | "I'm on this one"; a second moderator gets 409 `REPORT_ALREADY_CLAIMED` |
| POST | `/reports/:reportId/resolve` | `{ resolution: no_action\|content_removed\|user_warned\|user_suspended, note }` |
| POST | `/content/restore` | `{ targetType, targetId }` — undoes a **moderator's** takedown only |
| POST | `/users/:userId/suspend` | `{ reason, days? }` — `days` omitted means indefinite |
| POST | `/users/:userId/unsuspend` | |
| GET | `/audit-logs` | **admin only**: the trail records moderator actions |

Closing a report and acting on it are one call in one transaction, or the queue fills
with reports whose content is already gone. Closing twice is a 400 `REPORT_CLOSED`.

Suspension revokes every session in the same transaction — an account still signed in
on a phone is not suspended. The old access token then returns 401 `SESSION_REVOKED`;
signing in again is where the person is told `ACCOUNT_SUSPENDED` and why. A timed
suspension lifts itself on a cron rather than at next sign-in, so an expired ban reads
as over to everyone, the moderator included.

A moderator cannot suspend another moderator (403 `SUSPEND_STAFF`) — that is an admin's
call, because it is almost always either a mistake or a compromised account.

Restoring is limited to content a moderator removed. Bringing back something its author
chose to delete is a worse mistake than leaving a bad takedown up for an hour.

---

## Try it

[`printforge.postman_collection.json`](printforge.postman_collection.json) in this
folder is every endpoint below, pointed at `http://localhost:4000`. Import it, run
**Auth → POST /v1/auth/register**, and the token, refresh token and user id are saved
into collection variables that every other request uses. Ids are captured as you go,
so creating a post fills in `{{postId}}` for the answer and comment calls under it.

Regenerate it with `npm run postman` whenever routes change — a collection that has
drifted is worse than none.

## Endpoint count by phase

| Phase | Endpoints |
|---|---|
| 0 Platform | 3 |
| 1 Catalog | 5 |
| 2 Auth | 11 |
| 3 Me/profile | 14 |
| 4 Media | 4 |
| 5 Posts/answers/comments/social | 32 ✅ |
| 6 Communities | 11 ✅ |
| 7 Print requests | 12 ✅ |
| 8 Messaging | 9 ✅ |
| 9 Notifications | 7 ✅ |
| 10 Tools | 17 ✅ |
| 11 Trust & safety | 12 ✅ |
| **Total** | **137** |
