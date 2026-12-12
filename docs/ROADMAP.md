# Printforge Backend — Roadmap

Backend for the Printforge / ShapeStudioz 3D-printing community Android app.

Repo: `shape-studioz/printforge-backend` (companion to `shape-studioz/printforge-android`).

---

## 1. Where the app stands today

The Android app (`printforge-android`, ~17.7k lines of Kotlin) is a **complete UI prototype
with zero networking**:

| Fact | Evidence |
|---|---|
| No HTTP client, no serialization lib | `app/build.gradle.kts` has no Retrofit/Ktor/OkHttp/kotlinx-serialization |
| No internet permission | `AndroidManifest.xml` declares only `VIBRATE` |
| All content is in-memory samples | `data/repository/MockContentRepository.kt`, `data/mock/MockData.kt` |
| Catalogs are bundled CSVs | `assets/printers.csv` (543 rows), `materials.csv` (41), `problem_taxonomy.csv` (54) |
| Sign-in is a boolean | `SessionStore.signIn()` flips a DataStore flag; email/password fields are never read |
| Print requests are a global object | `PrintRequestStore` — `mutableStateListOf`, `var nextId = 4` |

The good news: the seam is already cut. `data/repository/Repositories.kt` defines
`ContentRepository`, `PrinterRepository`, `MaterialRepository`, `ProblemRepository`,
`MessagingRepository`, and `SessionStore` is an interface. Hilt's `DataModule` binds the
mock implementations. **Network-backed implementations bind in the same place and the
ViewModels do not change.** That is the whole integration strategy.

## 2. Target stack

| Concern | Choice | Why |
|---|---|---|
| Runtime | Node.js 22 LTS (ESM) | Free, fast, team already runs Node services |
| HTTP | Express 5 | Smallest surface, native async error propagation |
| DB | PostgreSQL 16+ | Asked for. Free tier: Neon / Supabase / Railway |
| DB access | `pg` + hand-written SQL in `*.db.js` factories | The Salesmate `data-access` pattern — no ORM magic, every query reviewable |
| Migrations | Plain JS `up`/`down` files + in-repo runner | Salesmate `YYYYMMDDHHMMSS-create-table-<name>.js` convention |
| Validation | `zod` | Schema is the contract; one place for request shape |
| Auth | Argon2id + JWT access (15 min) / rotating refresh (30 d) + Google ID token | Matches the Login/Register screens that already exist |
| Files | Google Cloud Storage, **V4 signed upload URLs** | Asked for. Bytes never pass through the API |
| Logging | `pino` + request-id correlation + audit table | Asked for ("proper logs") |
| Realtime | Socket.IO (phase 8), REST-first | Chat screen already animates newly sent messages |
| Push | FCM HTTP v1 (phase 9) | Notifications screen exists, push does not |
| Docs | OpenAPI 3.1, generated from the zod schemas | One source of truth |

**Free Postgres recommendation:** Neon free tier (0.5 GB, scale-to-zero, branching —
branches give you a throwaway DB per PR). Supabase free tier is the alternative if you
also want their storage/auth later. Local dev runs on Docker Compose.

## 3. Layering

```
request → routes (verbs + middleware)
        → validators (zod, parses & narrows input)
        → controller (HTTP in, HTTP out; no business rules)
        → service / use-case (the rules, transactions, events)
        → data-access *.db.js (SQL only, returns rows)
        → Postgres
```

Rules that keep it honest:

1. A `.db.js` file contains **SQL and mapping, nothing else** — no HTTP, no auth, no
   business branching. It is a factory: `module.exports = ({ db }) => ({ findById, insert })`.
2. A service never touches `req`/`res`. A controller never writes SQL.
3. Every write that spans two tables runs inside `withTransaction`.
4. Errors are thrown as `AppError` subclasses; one error middleware turns them into the
   single response envelope. No `res.status(500)` scattered in controllers.
5. Every response is `{ data, meta }` or `{ error: { code, message, details, requestId } }`.

## 4. Directory structure

```
printforge-backend/
├── docs/                       ROADMAP.md, API.md, ANDROID-CHANGES.md, DB.md
├── migrations/                 YYYYMMDDHHMMSS-*.js   (Salesmate convention)
├── seeds/                      catalog CSV → DB (printers, materials, symptoms)
├── scripts/                    migrate.js, seed.js, dev helpers
├── src/
│   ├── config/                 env parsing + typed config object
│   ├── db/                     pool, transaction helper, migration runner
│   ├── shared/
│   │   ├── errors/             AppError taxonomy
│   │   ├── http/               asyncHandler, respond, pagination, envelope
│   │   ├── logger/             pino + request-id + redaction
│   │   ├── security/           password hashing, tokens, rate limits
│   │   └── util/               ids, slugs, time, cursor codec
│   ├── middleware/             auth, requestId, requestLog, errorHandler, rateLimit, validate
│   ├── modules/
│   │   ├── auth/               auth.routes|controller|service|db|schema .js
│   │   ├── users/              profile, printers, materials, interests, follows
│   │   ├── catalog/            printers, materials, symptoms (+ ETag sync)
│   │   ├── media/              GCS signed upload, commit, delete
│   │   ├── posts/              posts, feed, explore, search, likes, saves
│   │   ├── answers/            answers, votes, accept
│   │   ├── comments/
│   │   ├── communities/
│   │   ├── requests/           print requests + offers ("Find a Maker")
│   │   ├── messaging/          conversations, messages
│   │   ├── notifications/      feed + device tokens + push
│   │   ├── tools/              print log, filament spools & usage
│   │   └── moderation/         reports, blocks
│   ├── app.js                  express wiring
│   └── server.js               listen + graceful shutdown
└── tests/
```

## 5. Phases

Each phase ends with: migrations applied, endpoints live, tests green, one commit.
**Pick up from the last completed phase — nothing earlier gets rewritten.**

| # | Phase | Delivers | State |
|---|---|---|---|
| 0 | Foundation | Repo, config, logger, errors, pool, migration runner, health, Docker Compose, CI | ☐ |
| 1 | Catalog | `printer_models`, `materials`, `symptoms` + CSV seeds + `GET /catalog/*` with ETag | ☐ |
| 2 | Identity | users, sessions, register/login/Google/refresh/logout/forgot/reset/verify, `GET /me` | ☐ |
| 3 | Profile & onboarding | onboarding step state, profile edit, owned printers, materials, interests, stats | ☐ |
| 4 | Media | `media_assets`, GCS V4 signed upload + commit + cleanup job | ☐ |
| 5 | Content | posts, feed, explore, search, answers, comments, likes, saves, accept, solved fixes | ☐ |
| 6 | Communities | communities, membership, community feeds | ☐ |
| 7 | Print requests | requests, offers, status machine | ☐ |
| 8 | Messaging | conversations, messages, Socket.IO | ☐ |
| 9 | Notifications | notification feed, read state, FCM device tokens + push fan-out | ☐ |
| 10 | Tools | print logs, filament spools, usage | ☐ |
| 11 | Trust & safety | reports, blocks, admin endpoints, audit log, rate limits | ☐ |
| 12 | Hardening | OpenAPI, integration tests, metrics, deploy runbook | ☐ |

## 6. Conventions carried over from Salesmate

Kept:

- Migration files `migrations/YYYYMMDDHHMMSS-create-table-<name>.js`, raw SQL in
  `up`/`down`, `CREATE TABLE IF NOT EXISTS`, `down` drops what `up` made.
- **One index per migration file**, never inlined in the create-table file, named
  `<table>_<cols>_idx`, file named `add-index-<index-name>-on-<table>.js`.
- `id UUID NOT NULL DEFAULT gen_random_uuid()` primary key.
- `JSONB` for structured columns.
- Data access as factory modules returning named query functions.

Deliberately changed, with reasons:

- **`TIMESTAMPTZ`, not `TIMESTAMP WITHOUT TIME ZONE`.** Salesmate is a per-account CRM
  with a known account timezone; this is a consumer app whose users span timezones and
  whose client is a phone that can move between them. Naive timestamps would silently
  shift "2 hours ago".
- **`created_by`/`updated_by` are `UUID` referencing `users(id)`, not `BIGINT`**, and are
  only on tables where authorship is a real concept. There is no tenant, so there is no
  `linkname` column and no `linkname`-leading index.
- **Uniqueness is enforced in the database** (`UNIQUE` constraints on email, username,
  community slug, one-like-per-user). Salesmate pushes this to the app layer; for a
  public signup funnel that is a race condition waiting to happen.
