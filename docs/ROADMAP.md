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

**Clean Architecture.** The full tour is in [../ARCHITECTURE.md](../ARCHITECTURE.md);
this is the summary the rest of the roadmap assumes.

```
infrastructure ──> adapters ──> application ──> domain
                                     ▲
                       adapters implement the ports
                       declared here, so the arrow
                       still points inward
```

```
request → route → validate (zod) → controller → use case → port
        → repository → *.db.js (SQL only) → Postgres
```

Rules that keep it honest:

1. `domain/` imports **nothing** — no database, no HTTP, no config, no npm package. A
   rule that needs a number from outside takes it as an argument.
2. `application/` depends on its own **ports**, never on an implementation. A `.db.js`
   file contains SQL and nothing else.
3. A use case never touches `req`/`res`; a controller never writes SQL and returns a
   plain `{ statusCode, body }`.
4. Every write that spans two tables runs inside `transaction.run(...)`.
5. Errors: `DomainError` → `ApplicationError` (carries the status) → one envelope. No
   `res.status(500)` scattered anywhere.
6. Every response is `{ data, meta }` or `{ error: { code, message, details, requestId } }`.
7. `infrastructure/container.js` is the only file that picks which adapter implements
   which port. The dependency rule is enforced by eslint, not by goodwill.

## 4. Directory structure

```
printforge-backend/
├── ARCHITECTURE.md             the layer tour, with the reasoning
├── docs/                       ROADMAP.md, API.md, ANDROID-CHANGES.md, DB.md, STORAGE.md
├── migrations/                 YYYYMMDDHHMMSS-*.js   (Salesmate convention)
├── seeds/                      catalog CSV → DB (printers, materials, symptoms)
├── scripts/                    migrate.js, seed.js, sweep-media.js
├── src/
│   ├── domain/                 ░ imports NOTHING
│   │   ├── entities/           user, owned-printer, session, auth-token, media-asset, catalog
│   │   ├── value-objects/      email, username
│   │   └── constants/          user, onboarding-step, technology, catalog, interest, media
│   ├── application/            ░ imports domain only
│   │   ├── repositories/       PORTS: user, session, catalog, media, audit
│   │   ├── services/           PORTS: storage, mailer, token, password, clock, transaction
│   │   ├── use-cases/          auth/ profile/ catalog/ media/  (+ posts/ … in phase 5)
│   │   ├── mappers/            row ↔ entity ↔ API dto
│   │   ├── errors/             ApplicationError taxonomy + translateDomainError
│   │   └── common/             pagination, audit vocabulary
│   ├── adapters/               ░ knows the technology
│   │   ├── inputs/             DRIVING
│   │   │   ├── http/           controllers/ validators/ routes/ format-response.js
│   │   │   └── crons/          sweep-abandoned-media
│   │   └── service-providers/  DRIVEN
│   │       ├── postgres/       pool, migrator, data-access/, repositories/
│   │       ├── gcs/ jwt/ argon2/ mail/ google/ system/
│   ├── infrastructure/         ░ frameworks + the one wiring file
│   │   ├── container.js        ★ picks which adapter implements which port
│   │   ├── http/               express-app, http-callback, middleware/
│   │   ├── config/             the only reader of process.env
│   │   └── logger/             pino + request-id in async-local storage
│   ├── utilities/              pure functions: csv, time
│   ├── rest-service.js         the one route table
│   └── index.js                boot, migrate, listen, drain on SIGTERM
└── tests/                      unit/ (fake ports) + integration/ (real app, real db)
```

Phase 5 and later add a folder under `use-cases/`, `controllers/` and `routes/` each —
never a new layer.

## 5. Phases

Each phase ends with: migrations applied, endpoints live, tests green, one commit.
**Pick up from the last completed phase — nothing earlier gets rewritten.**

| # | Phase | Delivers | State |
|---|---|---|---|
| 0 | Foundation | Repo, config, logger, errors, pool, migration runner, health, Docker Compose, CI | ✅ |
| 1 | Catalog | `printer_models`, `materials`, `symptoms` + CSV seeds + `GET /catalog/*` with ETag | ✅ |
| 2 | Identity | users, sessions, register/login/Google/refresh/logout/forgot/reset/verify | ✅ |
| 3 | Profile & onboarding | onboarding step state, profile edit, owned printers, materials, interests, stats | ✅ |
| 4 | Media | `media_assets`, GCS V4 signed upload + commit + cleanup job | ✅ |
| 4.5 | **Clean Architecture restructure** | Phases 0–4 moved onto `domain/ application/ adapters/ infrastructure/`; ports, mappers, container, eslint dependency rule. No behaviour change — the same 50 tests pass | ✅ |
| 5 | Content | posts, feed, explore, search, answers, comments, likes, saves, accept, solved fixes, follows | ✅ |
| 6 | Communities | communities, membership, join requests, moderation, community feeds | ✅ |
| 7 | Print requests | requests, offers, accept/decline/withdraw, status machine, near-me search | ✅ |
| 8 | Messaging | conversations, messages, read state, Socket.IO namespace | ✅ |
| 9 | Notifications | feed with grouping, read state, mute switches, FCM device tokens + push fan-out | ✅ |
| 10 | Tools | print logs, filament spools and their ledger, cost calculator and its settings | ✅ |
| 11 | Trust & safety | reports with an urgency-ordered queue, blocking, moderator takedown and restore, suspension with session revocation, admin audit trail | ✅ |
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
