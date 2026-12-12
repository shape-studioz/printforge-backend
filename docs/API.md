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

## 5. Posts & feed — `/v1/posts`

| Method | Path | Notes |
|---|---|---|
| GET | `/` | `?type=question\|showcase&status=solved\|open&printerId=&symptomId=&materialId=&tag=&communityId=&authorId=&q=&sort=recent\|top&limit=&cursor=` — one endpoint behind Home, Explore/Showcase, Explore/Forge Help and search |
| POST | `/` | create; `type, title, body, printerId?, symptomId?, printContext{}, tags[], tried[], mediaIds[], communityId?` |
| GET | `/:id` | post + author + printer/material/symptom labels + viewer state |
| PATCH | `/:id` | author only, within edit window |
| DELETE | `/:id` | author or moderator, soft delete |
| POST | `/:id/like` / DELETE | returns new `likeCount` |
| POST | `/:id/save` / DELETE | |
| POST | `/:id/view` | fire-and-forget view counter, deduped per user per day |
| POST | `/:id/report` | `{ reason, note }` |
| GET | `/:id/answers` | `?sort=accepted-first\|votes\|recent` |
| GET | `/:id/comments` | |
| GET | `/fixes` | solved questions + their accepted answer, `?group=&printerId=&limit=` — Explore "Fixes" tab and the Home suggestion strip |
| GET | `/similar-solved` | `?symptomId=&title=&printerId=&materialId=&limit=3` — the composer's live "already solved" hint |
| GET | `/trending-tags` | |

## 6. Answers — `/v1/answers`

| Method | Path | Notes |
|---|---|---|
| POST | `/v1/posts/:postId/answers` | `{ body, mediaIds[] }` |
| PATCH | `/:id` | author only |
| DELETE | `/:id` | |
| POST | `/:id/vote` | `{ value: 1 \| -1 \| 0 }` → new `voteCount` |
| POST | `/:id/accept` | **post author only**; sets `posts.accepted_answer_id`, bumps the answerer's `accepted` stat, notifies |
| DELETE | `/:id/accept` | un-accept (a thread is badged, never closed) |

## 7. Comments — `/v1/comments`

| Method | Path | Notes |
|---|---|---|
| POST | `/v1/posts/:postId/comments` | `{ body, answerId?, parentCommentId? }` |
| PATCH | `/:id`, DELETE `/:id` | author only |
| POST | `/:id/like` / DELETE | |

## 8. Users — `/v1/users`

| Method | Path | Notes |
|---|---|---|
| GET | `/:id` | public profile + stats + viewer.following |
| GET | `/:id/posts` | `?tab=posts\|answers\|prints\|saved` (saved = self only) |
| POST | `/:id/follow` / DELETE | |
| GET | `/:id/followers`, `/:id/following` | |
| GET | `/` | `?q=` people search |
| POST | `/:id/block` / DELETE | hides both ways |

## 9. Communities — `/v1/communities`

| Method | Path | Notes |
|---|---|---|
| GET | `/` | `?q=&category=&joined=true` |
| POST | `/` | `{ name, tagline, description, icon, colorHex, topics[], iconMediaId? }` → slug |
| GET | `/:id` | includes `viewer.isMember`, member/post/online counts |
| PATCH | `/:id` | owner or moderator |
| POST | `/:id/join` / DELETE `/:id/leave` | |
| GET | `/:id/posts` | |
| GET | `/:id/members` | `?role=` |
| PATCH | `/:id/members/:userId` | role change, owner only |
| DELETE | `/:id/members/:userId` | kick |

## 10. Print requests ("Find a Maker") — `/v1/print-requests`

| Method | Path | Notes |
|---|---|---|
| GET | `/` | `?status=&material=&city=&nearLat=&nearLng=&radiusKm=&mine=true&sort=` |
| POST | `/` | the 4-step form: `title, quantity, materialId, filamentBrand, colorName, printerType, deadline, fulfillment, weightGrams?, estTimeHours?, notes, budgetMin, budgetMax, currency, city, lat?, lng?, mediaIds[]` |
| GET | `/:id` | + offers if requester, + my offer if maker |
| PATCH | `/:id` | requester, while `open` |
| DELETE | `/:id` | cancel |
| POST | `/:id/offers` | `{ price, currency, etaDays, message }` — maker side |
| GET | `/:id/offers` | requester only |
| POST | `/offers/:offerId/accept` | requester; declines the rest, opens a conversation, status → `accepted` |
| POST | `/offers/:offerId/decline` / `/withdraw` | |
| POST | `/:id/status` | `{ status }`, guarded by the state machine below |

Status machine: `open → in_discussion → accepted → in_progress → completed`, with
`cancelled` reachable from anything before `completed`. The app's `nextStatus()` ladder
is exactly this, so it keeps working.

## 11. Messaging — `/v1/conversations`

| Method | Path | Notes |
|---|---|---|
| GET | `/` | direct + group list, newest activity first, with `unreadCount` |
| POST | `/` | `{ type, participantIds[], title?, communityId?, printRequestId? }`; direct conversations are deduped |
| GET | `/:id` | metadata + participants |
| GET | `/:id/messages` | `?limit=50&cursor=` (backwards) |
| POST | `/:id/messages` | `{ body, mediaIds[], clientMessageId }` — `clientMessageId` makes the optimistic bubble reconcilable |
| POST | `/:id/read` | `{ upToMessageId }` |
| DELETE | `/messages/:id` | sender, soft delete |
| POST | `/:id/typing` | ephemeral, socket only |

Socket.IO namespace `/ws` (phase 8), events: `message:new`, `message:read`,
`typing`, `conversation:updated`, `notification:new`. Auth via the access token
in the handshake.

## 12. Notifications — `/v1/notifications`

| Method | Path | Notes |
|---|---|---|
| GET | `/` | `?unreadOnly=true`, server sends `bucket: today\|this_week\|earlier` |
| GET | `/unread-count` | for the tab badge |
| POST | `/read` | `{ ids[] }` or `{ all: true }` |
| POST | `/devices` | `{ token, platform: android, appVersion }` — FCM registration |
| DELETE | `/devices/:token` | on sign-out |
| GET | `/preferences` / PUT | per-type mute switches |

## 13. Tools — `/v1/tools`

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/print-logs` | `{ title, printerRowId, materialId, durationMinutes, result, weightGrams, costs{}, notes, printedAt }` |
| PATCH/DELETE | `/print-logs/:id` | |
| GET/POST | `/spools` | filament tracker: `{ materialId, brand, colorName, totalGrams, remainingGrams, cost, purchasedAt }` |
| PATCH/DELETE | `/spools/:id` | |
| POST | `/spools/:id/usage` | `{ grams, printLogId?, note }` — decrements remaining |
| GET | `/spools/:id/usage` | |
| GET | `/cost-defaults` | electricity rate, machine amortisation, labour — so the calculator's constants are tunable without an app release |

## 14. Moderation & admin — `/v1/admin` (role `admin`/`moderator`)

| Method | Path |
|---|---|
| GET | `/reports` `?status=open` |
| POST | `/reports/:id/resolve` `{ action: dismiss\|remove\|suspend, note }` |
| POST | `/users/:id/suspend` / `/unsuspend` |
| GET | `/audit-logs` `?actorId=&entityType=&from=&to=` |
| POST | `/catalog/printers` | add a machine without an app release |

---

## Endpoint count by phase

| Phase | Endpoints |
|---|---|
| 0 Platform | 3 |
| 1 Catalog | 5 |
| 2 Auth | 11 |
| 3 Me/profile | 14 |
| 4 Media | 4 |
| 5 Posts/answers/comments | 25 |
| 6 Communities | 9 |
| 7 Print requests | 11 |
| 8 Messaging | 8 |
| 9 Notifications | 7 |
| 10 Tools | 11 |
| 11 Admin | 6 |
| **Total** | **114** |
