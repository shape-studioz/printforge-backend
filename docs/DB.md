# Schema

Postgres 16. Every table is created by a migration in `migrations/`; this file is the
map, not the source of truth.

Conventions: `id UUID DEFAULT gen_random_uuid()` primary key, `TIMESTAMPTZ` everywhere,
`JSONB` for structured columns, one index per migration file named `<table>_<cols>_idx`.
Catalog tables keep human-readable slug ids instead, because the app already ships those
ids in its bundled CSVs.

## Phase 1 — catalog

| Table | Key | Notes |
|---|---|---|
| `printer_models` | `id` TEXT (`bambu-lab-a1`) | 543 rows. `search_index` is every alias flattened, trigram-indexed. `is_active` retires a row; nothing is deleted because `user_printers` points here |
| `materials` | `id` TEXT (`pla`) | 41 rows. `is_abrasive` / `needs_enclosure` are columns because the composer branches on them |
| `symptoms` | `id` TEXT (`warping`) | 54 rows. `group_name`, not `group` — GROUP is reserved |
| `catalog_versions` | `catalog` | One row per catalog; bumped only on a real change, so `If-None-Match` keeps returning 304 |

## Phase 2 — identity

### `users`

| Column | Why it is the way it is |
|---|---|
| `email CITEXT UNIQUE` | Case-insensitive uniqueness in the column type, not in whichever query remembers `lower()` |
| `password_hash` **nullable** | A Google-only account has no password; a placeholder hash would be a lie every login path has to check around |
| `google_sub UNIQUE` nullable | Set when Google is linked, which can happen after a password signup |
| `users_credential_check` | `password_hash IS NOT NULL OR google_sub IS NOT NULL` — an account with neither can never sign in again |
| `username CITEXT UNIQUE` | Derived from the display name at signup, with a numeric suffix on collision |
| `status` | `active` / `suspended` / `deleted`. Rows are never removed: posts, answers and accepted-answer credit all reference the author |
| `onboarding_step` | Mirrors `OnboardingStep` in the app, so setup resumes on another device. Today the app keeps this in local DataStore and loses it on reinstall |
| `role` | `user` / `moderator` / `admin` |

### `user_sessions` and `refresh_tokens`

Two tables, deliberately.

`user_sessions` is the **logical device**: a stable id, which is what the access token's
`sid` claim points at, so an access token issued seconds before a rotation stays valid
for the rest of its fifteen minutes.

`refresh_tokens` is **one row per token ever issued** for that session, stored hashed
(SHA-256 of random bytes — never a JWT, because a JWT cannot be revoked without a
blocklist and "sign out of all devices" has to work the moment it is tapped).

Rotation inserts a new row and marks the old one `used_at`; the old row stays. That
leftover row is the entire basis of **reuse detection**: a token that was overwritten in
place leaves nothing to recognise when the stolen copy comes back. When an already-used
or revoked token is presented, the session and all its tokens are revoked — the thief
and the real device both lose it, which is the correct outcome.

The guarded `UPDATE … WHERE used_at IS NULL` is also the concurrency control: two
requests racing with the same token mean only one matches, and the loser is treated as a
replay on its next attempt.

### `auth_tokens`

Single-use email-verification and password-reset tokens, stored hashed with a
`consumed_at` so a forwarded reset link cannot be used twice. Issuing a new one retires
the outstanding ones of the same type.

### `audit_logs`

Who did what, to what, from where. Separate from the pino stream on purpose: application
logs get rotated away, this answers "when was this password changed and from which IP"
months later and is queryable with SQL.

`actor_id` is **not** a foreign key — a failed sign-in has no actor yet, and the trail
has to outlive the account it describes.

## Phase 3 — profile and onboarding

| Table | Notes |
|---|---|
| `user_printers` | One row per *configuration*, not per model: five identical A1s are one row with `quantity = 5`, but an A1 with a 0.4 nozzle and one with a 0.6 are two rows. Server-assigned id — the app's `printerId + "#" + index` collides after a delete-then-add |
| `user_materials` | Join table, not an array column, because the Home feed joins on it for "fixes for your filament" |
| `user_interests` | `TEXT` + CHECK rather than a Postgres ENUM: adding a value to an enum type locks it, swapping a CHECK is cheap, and this list will grow |
| `user_stats` | Denormalised counters, created in the same statement as the user so every profile read joins a row that is guaranteed to exist. The profile header shows five numbers and every feed card shows the author's answer count; `COUNT(*)` per card turns one feed query into a dozen scans |

`users_credential_check` was widened in `20261212140000` to exempt deleted rows: a soft
delete clears both the password hash and the Google subject on purpose, which the
original constraint refused. The rule still holds for every live account.

## Phase 4 — media

`media_assets` tracks every file **from before it exists**. The row is written in
`pending` and only then is a signed URL handed out, so the object has an owner and a
size limit before anyone can write to it — otherwise a signed URL is an unattributable
write into the bucket.

`status` is the lifecycle: `pending` → `committed` (the object was verified to be there)
→ `deleted`. `entity_type` / `entity_id` are set when the asset is attached to a post,
profile photo or print request; the attach is guarded by `entity_id IS NULL`, so a
client cannot re-parent someone else's photos by sending their ids.

Anything still unattached after a day is swept — an abandoned composer is the normal
case. See `docs/STORAGE.md`.

## Content (phase 5)

`posts` is one table and two shapes. A `type` of `question` can be solved and takes
answers; a `showcase` never is and takes only comments. Splitting them into two tables
would have doubled every listing, every like and every piece of media handling to
serve one `WHERE`.

| Table | Notes |
|---|---|
| `posts` | `type`, `status`, `accepted_answer_id`, `print_context JSONB`, `tags TEXT[]`, `tried TEXT[]`, and a **generated** `search_tsv` (title weighted `A`, body `B`) |
| `answers` | `vote_count`; accepted-ness lives on the post, not here, so a question can only ever have one |
| `answer_votes` | PK `(answer_id, user_id)` — one person, one vote, enforced by the key rather than by code |
| `comments` | `post_id` always set, even on a reply, so rendering a thread is one query and never a recursion |
| `post_likes`, `post_saves`, `comment_likes` | join tables; the denormalised counter on the parent moves in the same transaction |
| `post_views` | PK `(post_id, user_id, viewed_on DATE)` — re-opening a thread all afternoon counts once |
| `follows` | `follows_not_self_check`; a self-follow is impossible rather than merely discouraged |
| `user_blocks` | arrived here because every listing already filters on it; the endpoints come in phase 11 |
| `follow_requests` | PK `(requester_id, target_id)`; waiting to follow a private account. Separate from `follows` so that a row there always means access |

`users.is_private` and `posts.visibility` (`public`, `followers`, `private`) decide who reads a
post. The rule is written once, in `data-access/visibility.js`, and applied at read time, so
switching an account to private covers everything already published.

The counters (`like_count`, `answer_count`, `comment_count`, `save_count`,
`view_count`) are **maintained by the use case in the same transaction as the row they
count**, never by a trigger. A trigger is invisible at the call site, and the first
person to debug a drifting count has to find it before they can read the code.

`search_tsv` is a generated column, so it cannot fall out of step with the text it
indexes — there is no path that writes a title without writing the index.

## Communities (phase 6)

| Table | Notes |
|---|---|
| `communities` | `slug` unique and immutable — a renameable address is a link that dies; `visibility`, `join_policy`, `rules TEXT[]`, denormalised `member_count`/`post_count`, and a generated `search_tsv` |
| `community_members` | PK `(community_id, user_id)`: one membership per person per room, enforced by the key. `status` carries `pending`, so a request-to-join room needs no second table |

A `banned` row is **kept**, never deleted — removing it would let the banned person
re-join by tapping the button again, which is the one thing a ban is for. A `pending`
row does not move `member_count`: a room showing 40 members with 12 still waiting is a
lie its moderators would have to explain.

`posts.community_id` gained its foreign key here (it was written in phase 5, before
`communities` existed) with `ON DELETE SET NULL`: closing a room must not delete the
questions people asked in it.

## Print requests (phase 7)

| Table | Notes |
|---|---|
| `print_requests` | money as **integer minor units** (`budget_min_cents`), `status` on a six-state ladder, `lat`/`lng` as plain numerics, denormalised `offer_count`, generated `search_tsv` |
| `print_request_offers` | `price_cents`, `status`, and a **unique partial index** on `(request_id, maker_id) WHERE status IN ('pending','accepted')` — one live offer per maker |

19.99 does not exist in binary floating point, so no amount is ever a float. The API
speaks whole units and the conversion happens once, in `value-objects/money.js`.

`lat`/`lng` are not PostGIS. The only question asked of them is "within N km", which a
bounding box on `print_requests_location_idx` plus a Haversine ordering answers at this
size; PostGIS is a dependency to add when the data justifies it.

A withdrawn or declined offer is kept rather than deleted: the requester should see
that someone offered and pulled out, and a maker should not be able to erase a price
they quoted. The unique index is partial so a maker who withdrew may bid again.

`print_requests_accepted_check` keeps `accepted_offer_id` and `accepted_maker_id` in
step — either half alone is a row nobody can render.

## Messaging (phase 8)

| Table | Notes |
|---|---|
| `conversations` | `direct_key` — the two participant ids sorted and joined, **unique** — is what makes "message Alice" idempotent; denormalised `last_message_at` and `last_message_id` for the inbox ordering |
| `conversation_participants` | PK `(conversation_id, user_id)` with `last_read_at` as the read marker, `muted`, and `left_at` instead of a delete |
| `messages` | `client_message_id` unique per conversation, so a retry on a flaky connection finds the row it already wrote |

`conversations.type = 'community'` is a community's own room, one per community by a partial
unique index. Only the server creates it.

The unread count is **computed** against each participant's read marker, not stored. A
per-person counter on the hottest table in the product is the number that drifts, and
the computation is one indexed range scan.

One read marker per person per conversation, rather than a `message_reads` row per
message per person: the only question anyone asks is "how many have I not seen".

`markRead` clamps with `GREATEST`, so a receipt that arrives late cannot un-read what
has since been seen — the read-state bug users report as "it keeps going bold again".

A deleted message keeps its row with the body blanked, so the thread keeps its order
and the read markers still point somewhere.

## Notifications (phase 9)

| Table | Notes |
|---|---|
| `notifications` | `user_id` is who hears, `actor_id` is who did it; `group_key` + `actor_count` collapse a burst into one line; `data JSONB` carries what the client needs to route the tap |
| `notification_preferences` | one row per person per type, written **only when something is turned off** — so a new type needs no backfill |
| `device_tokens` | the FCM token is the **primary key**, not `(user_id, token)` |

`notifications_not_self_check` makes a self-notification impossible in the schema as
well as in the use case: one missed check is an app that buzzes at you for liking your
own post.

The grouping index is partial on unread, so a notification already dealt with is never
reopened by a fifty-first like.

The device token is the key because a token identifies an *app install*, and the same
install can be signed into a different account. Signing in moves the row rather than
duplicating it — the difference between a clean handover and someone else's
notifications on your phone.

## Tools (phase 10)

| Table | Notes |
|---|---|
| `print_logs` | one print as it was run; costs in minor units, **stored, not recomputed** |
| `filament_spools` | `remaining_grams` denormalised, bounded by a CHECK against `total_grams` |
| `filament_usage` | append-only ledger; `grams` may be negative, because a correction is a row |
| `cost_defaults` | one row per person: electricity rate, printer watts, machine and labour rates, failure margin |

A log's cost is frozen at the moment it is written. Recomputing it from today's
electricity rate would quietly rewrite last year's numbers, and the whole point of the
log is to be able to look back.

`filament_spools_remaining_check` holds `0 <= remaining_grams <= total_grams`, and the
`adjustRemaining` statement repeats both bounds in its `WHERE`. The CHECK would catch a
violation too, but as a 500; the `WHERE` turns it into a row that does not match, which
the use case can answer with "that spool only has 50 g left".

`filament_usage` is never updated or deleted. Editing a usage row would make the ledger
describe a print that did not happen; a negative row makes the drift and its correction
both visible, which is what someone comparing the app to a kitchen scale actually wants
to see.

`cost_defaults` lives server-side because an electricity rate that needs a store release
to change is an electricity rate that stays wrong — and because the server prices every
saved log with the same numbers the calculator shows.

## Trust & safety (phase 11)

| Table | Notes |
|---|---|
| `reports` | one queue for every target type; `target_type` / `target_id` carry **no** foreign key |
| `user_blocks` | created in phase 5, given its reverse index here |
| `users.suspended_*` | why an account is shut, by whom, and until when |
| `posts/answers/comments.removed_by`, `.removed_reason` | a moderator's takedown, told apart from an author's own delete |

The polymorphic target has no foreign key on purpose: a report must outlive the thing
it is about, or deleting the post erases the evidence that it was deleted for a reason.

`reports_reporter_open_idx` is unique and partial on the open states. Reporting the same
thing again after a dismissal is allowed — it may have changed — while two taps in a
row cannot both land. The uniqueness is in the index because two taps race, and the
loser has to lose in the database.

Removal reuses `deleted_at` rather than adding a second flag. Every read in the product
already excludes deleted rows; a parallel `removed_at` would mean auditing a dozen
queries and finding the one that was missed in production. What is added is who removed
it and why — enough to answer "where did my post go" and to undo it.

`suspended_until IS NULL` on a suspended account means indefinite. It is allowed and it
is the exception: it is the only state that needs a human to come back, and a queue of
those is how someone stays banned for a week-long offence.

## Still to come

Phase 12 is hardening: OpenAPI, metrics, deploy runbook — no new tables.
