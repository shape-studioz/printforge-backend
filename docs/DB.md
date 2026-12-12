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

## Still to come

Phases 5–11 add: `posts`, `post_media`, `answers`, `answer_votes`, `comments`,
`post_likes`, `saved_posts`, `follows`, `communities`, `community_members`,
`print_requests`, `print_request_offers`, `conversations`, `conversation_participants`,
`messages`, `notifications`, `device_tokens`, `print_logs`, `filament_spools`,
`filament_usage`, `reports`, `blocks`.
