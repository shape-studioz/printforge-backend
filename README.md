# Printforge Backend

Node.js + PostgreSQL backend for the Printforge / ShapeStudioz 3D-printing community app
(`shape-studioz/printforge-android`).

- **Plan** — [`docs/ROADMAP.md`](docs/ROADMAP.md): stack, layering, 12 build phases
- **API** — [`docs/API.md`](docs/API.md): every endpoint, the envelope, paging, auth
- **Client work** — [`docs/ANDROID-CHANGES.md`](docs/ANDROID-CHANGES.md): what the app has to change
- **Schema** — [`docs/DB.md`](docs/DB.md): tables, keys and why they are shaped that way
- **Uploads** — [`docs/STORAGE.md`](docs/STORAGE.md): the GCS signed-upload flow and bucket setup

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

```
request → routes → validate (zod) → controller → service → *.db.js → Postgres
```

- A **`.db.js`** file holds SQL and row mapping, nothing else. It is a factory:
  `export function makeXDb({ one, many }) { return { findById, insert } }`, so a test can
  hand in a fake and a caller inside a transaction gets the transaction's client without
  this file knowing about either.
- A **service** holds the rules and owns transactions. It never sees `req`/`res`.
- A **controller** translates HTTP to a service call and back. It never writes SQL.
- Errors are thrown as `AppError` subclasses; `src/middleware/errorHandler.js` is the
  only place that knows about status codes. Client errors carry a stable `code` the app
  can branch on; server errors are logged in full and answered generically.
- Every response is `{ data, meta }` or `{ error: { code, message, details, requestId } }`.

## Migrations

Salesmate convention, enforced by the runner in `src/db/migrator.js`:

- `migrations/YYYYMMDDHHMMSS-<verb>-<subject>.js`, exporting `up(sql)` and `down(sql)`
- raw SQL, `CREATE TABLE IF NOT EXISTS`, `down` undoes exactly the `up`
- **one index per file**, named `<table>_<cols>_idx`, file
  `add-index-<index-name>-on-<table>.js` — never inlined in a create-table migration

The runner adds an advisory lock (safe with several replicas booting together) and a
checksum per applied file. **Never edit a migration that has run — write a new one.**
The runner refuses to continue if an applied file changed on disk, because silent schema
drift between environments is the kind of bug that only shows up in production.

## Environment

Every variable is listed in `.env.example` and parsed once in `src/config/index.js`.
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
