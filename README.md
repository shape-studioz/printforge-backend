# Printforge Backend

Node.js + PostgreSQL backend for the Printforge / ShapeStudioz 3D-printing community app
(`shape-studioz/printforge-android`).

- **Plan** — [`docs/ROADMAP.md`](docs/ROADMAP.md): stack, layering, 12 build phases
- **API** — [`docs/API.md`](docs/API.md): every endpoint, the envelope, paging, auth
- **Client work** — [`docs/ANDROID-CHANGES.md`](docs/ANDROID-CHANGES.md): what the app has to change
- **Schema** — [`docs/DB.md`](docs/DB.md): tables, keys and why they are shaped that way
- **Uploads** — [`docs/STORAGE.md`](docs/STORAGE.md): the GCS signed-upload flow and bucket setup
- **Postman** — [`docs/printforge.postman_collection.json`](docs/printforge.postman_collection.json): all 141 requests, pointed at localhost. Import it, run **Auth → register**, and every other request picks up the token. Regenerate with `npm run postman` after changing routes.

## Quick start

```bash
nvm use                      # Node 22+ (see .nvmrc)
npm install
cp .env.example .env         # then set the two JWT secrets: openssl rand -base64 48
docker compose up -d         # Postgres 16 on :5432
npm run migrate              # apply the schema
npm run seed                 # load the printer / material / symptom catalogs
npm run dev                  # http://localhost:4000
```

Check it:

```bash
curl localhost:4000/health
curl localhost:4000/health/ready
curl localhost:4000/v1/config
curl "localhost:4000/v1/catalog/printers?q=ender%203%20v3&limit=5"
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | watch-mode server |
| `npm start` | production server (migrates on boot unless `RUN_MIGRATIONS_ON_BOOT=false`) |
| `npm run migrate` | apply pending migrations |
| `npm run migrate:status` | applied / pending / drifted |
| `npm run migrate:down -- --count=1` | roll back |
| `npm run migrate:create -- create-table-posts` | scaffold a migration |
| `npm run seed` | idempotent catalog seed from `seeds/*.csv` |
| `npm run sweep:media` | delete abandoned uploads (run on a schedule) |
| `npm test` | unit + integration tests (needs the database up and seeded) |
| `npm run lint` | eslint |

## How the code is organised

**Clean Architecture** — four layers, every dependency pointing inward. The full tour,
with the reasoning, is in **[ARCHITECTURE.md](ARCHITECTURE.md)**; the short version:

```
src/
├── domain/            entities, value objects, constants — imports NOTHING
├── application/       use cases, ports, mappers, errors  — imports domain only
├── adapters/
│   ├── inputs/        driving:  http controllers, validators, routes, crons
│   └── service-providers/
│                      driven:   postgres, gcs, jwt, argon2, mail, google
├── infrastructure/    express, config, logger, container.js (the one wiring file)
├── utilities/         pure functions that belong to no layer
├── rest-service.js    the route table — "what does this API expose"
└── index.js           boot, migrate, listen, drain on SIGTERM
```

```
request → route → validate (zod) → controller → use case → port → repository → *.db.js → Postgres
```

- A **use case** is one file, one operation, with its dependencies injected. It holds the
  rules and owns transactions, and never sees `req`/`res` or a SQL string.
- A **port** (`application/repositories/`, `application/services/`) is what a use case is
  allowed to ask for. An adapter that fails to implement one stops the process at boot
  and names the missing method.
- A **`.db.js`** file holds SQL and nothing else — no rules, no branching on business state.
- A **controller** takes a plain `httpRequest` and returns `{ statusCode, body }`. Express
  appears only in `infrastructure/`.
- `infrastructure/container.js` is the only file that decides which adapter implements
  which port. Swapping Postgres means editing that file and nothing else.
- Errors: `DomainError` → `ApplicationError` (carries the status) → one JSON envelope.
  Client errors carry a stable `code` the app can branch on; server errors are logged in
  full and answered generically.
- Every response is `{ data, meta }` or `{ error: { code, message, details, requestId } }`.

The dependency rule is enforced by `no-restricted-imports` in `eslint.config.js`, per
layer — a use case that imports `pg` fails `npm run lint`.

## Migrations

Salesmate convention, enforced by the runner in `src/adapters/service-providers/postgres/migrator.js`:

- `migrations/YYYYMMDDHHMMSS-<verb>-<subject>.js`, exporting `up(sql)` and `down(sql)`
- raw SQL, `CREATE TABLE IF NOT EXISTS`, `down` undoes exactly the `up`
- **one index per file**, named `<table>_<cols>_idx`, file
  `add-index-<index-name>-on-<table>.js` — never inlined in a create-table migration

The runner adds an advisory lock (safe with several replicas booting together) and a
checksum per applied file. **Never edit a migration that has run — write a new one.**
The runner refuses to continue if an applied file changed on disk, because silent schema
drift between environments is the kind of bug that only shows up in production.

## Environment

Every variable is listed in `.env.example` and parsed once in `src/infrastructure/config/index.js`.
A missing or malformed variable stops the process at boot with a list of what is wrong,
rather than failing on the first request that needed it.

## Deployment notes

- Any free Postgres works: **Neon** (recommended — database branching gives a throwaway
  copy per PR), Supabase or Railway. Set `DATABASE_URL` and `PGSSL=true`.
- Media goes straight to Google Cloud Storage via V4 signed URLs; the API never proxies
  bytes. On GCP use workload identity and leave `GOOGLE_APPLICATION_CREDENTIALS` unset.
- The process logs JSON to stdout with a request id on every line. Point the platform's
  log drain at it; do not write log files.
- `SIGTERM` drains in-flight requests before exiting, so a rolling deploy does not return
  connection resets to people mid-scroll.
