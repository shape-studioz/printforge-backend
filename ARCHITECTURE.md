# Architecture

Printforge's backend is built in **Clean Architecture**: four layers, with every
dependency pointing inward.

```
┌──────────────────────────────────────────────────────────────┐
│  infrastructure/        express, config, logger, container    │  ← knows everything
│  ┌────────────────────────────────────────────────────────┐  │
│  │  adapters/          http in · postgres, gcs, jwt out    │  │  ← knows the technology
│  │  ┌──────────────────────────────────────────────────┐  │  │
│  │  │  application/   use cases · ports · mappers       │  │  │  ← knows the workflow
│  │  │  ┌────────────────────────────────────────────┐  │  │  │
│  │  │  │  domain/    entities · value objects       │  │  │  │  ← knows the rules
│  │  │  └────────────────────────────────────────────┘  │  │  │
│  │  └──────────────────────────────────────────────────┘  │  │
│  └────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

It combines the two house styles already in use at Salesmate. The **Rust** services
(`fields-manager`) supply the layer names and the dependency rule; the **Node** services
(`subscription`, `service-template`) supply the idioms — factory functions,
`index.js` composition roots, `*.db.js` data access, framework-agnostic controllers.

| Concern | Taken from | What it is here |
|---|---|---|
| Four layers, dependency rule | Rust `fields-manager` | `domain/ application/ adapters/ infrastructure/` |
| Ports as explicit contracts | Rust `*_repository_abstract.rs` | `application/repositories/*.repository.js` |
| Driving vs driven adapters | Rust `adapters/inputs/` vs `service_providers/` | the same two folders, the same meaning |
| Mappers as a first-class layer | Rust `application/mappers/` | `application/mappers/*.mapper.js` |
| One file per use case | both | `application/use-cases/<group>/<verb>-<noun>.js` |
| Factory functions, injected deps | Node `makeAddNewCoupon({ couponDb })` | identical, in ESM |
| `index.js` composition root per layer | Node `use-cases/index.js` | identical |
| SQL isolated in `*.db.js` | Node `data-access/` | `adapters/service-providers/postgres/data-access/` |
| Framework-agnostic controllers | Node `httpRequest` + `formatResponse` | `controllers/` + `http-callback.js` |
| Shared cross-cutting helpers | Node `common-use-cases` package | `application/common/` (a folder, not a package) |

**Deliberately not copied:** Joi (zod is already here and composes better), CommonJS
(this is greenfield ESM on Node 22+), `common-use-cases` as a published package (one
service does not need a release step), `linkname` tenancy and Istio header trust
(Printforge has no tenant and no service mesh), and `.feature` Gherkin files (the
`.spec.js` beside a use case stays; the Cucumber layer only pays off with a QA team
writing scenarios).

---

## The four layers

### `domain/` — what is true, regardless of anything

Entities, value objects and constants. **It imports nothing.** No database, no HTTP, no
config, no logger, no npm package. ESLint enforces that (see *The dependency rule* below).

```js
// domain/entities/user.entity.js
missingForOnboarding() {
  const missing = [];
  if (!userType)   missing.push({ field: 'userType',   message: 'Pick whether you own a printer.' });
  if (!experience) missing.push({ field: 'experience', message: 'Pick an experience level.' });
  if (userType === UserType.OWNER && printers.length === 0) {
    missing.push({ field: 'printers', message: 'Add at least one printer.' });
  }
  return missing;
}
```

That rule — *an owner must list a machine, an explorer need not* — is the product, not a
validation detail. Writing it here instead of in a zod schema means a cron job, an admin
script or a future queue consumer cannot walk past it.

Entities are **frozen and expose behaviour, not fields**, so nothing downstream can put a
user into a state the rules forbid. They collect every problem and throw once:

```js
makeUser({ displayName: 'A', email: 'x@y.com' })
// DomainValidationError: [
//   { field: 'displayName', message: 'Enter your name.' },
//   { field: 'credentials',  message: 'An account needs a password or a linked Google identity.' },
// ]
```

When a rule needs a number from the outside world, the number is **passed in** rather
than read:

```js
// domain/entities/media-asset.entity.js
export function assertUploadAllowed({ kind, contentType, sizeBytes }, limits) { … }
```

"A video may not exceed the limit" is ours. *What* the limit is, is deployment
configuration — so `infrastructure/container.js` hands it down and the domain stays pure.

### `application/` — what the product does

Use cases, the ports they depend on, the mappers between shapes, and the error taxonomy.
It imports `domain/` and its own ports, and nothing else.

**One file per use case**, named for what it does:

```
application/use-cases/auth/
├── register-user.js          ├── reset-password.js
├── login-user.js             ├── change-password.js
├── sign-in-with-google.js    ├── verify-email.js
├── refresh-session.js        ├── resend-verification.js
├── logout.js                 ├── issue-session.js          ← used by three others
├── logout-all.js             ├── allocate-username.js
├── list-sessions.js          ├── issue-email-verification.js
├── request-password-reset.js └── index.js                  ← injects the ports
```

A use case may depend on another use case. It may never depend on an adapter.

**Ports** (`application/repositories/`, `application/services/`) state what a use case is
allowed to ask for, in the domain's words — `findByEmail`, `softDelete` — never the
database's. JavaScript has no interfaces, so the contract is declared as data and checked
at wiring time:

```js
export const UserRepositoryPort = definePort('UserRepository', [
  'findById', 'findPrincipal', 'findByEmail', 'findByGoogleSubject', 'create', …
]);
```

`assertImplements` runs inside every adapter factory, so a missing method is a **refusal
to boot that names it** rather than `TypeError: x.findById is not a function` on one
endpoint at 2am. `createFake()` gives a test every method, each throwing unless stubbed,
so an unexpected call is loud instead of an `undefined` flowing quietly onward.

The ports as they stand: `UserRepository` (29), `SessionRepository` (13),
`CatalogRepository` (12), `MediaRepository` (10), `AuditRepository` (2), plus
`StorageService`, `MailerService`, `TokenService`, `PasswordService`, `ClockService` and
`TransactionService`.

`ClockService` exists because `new Date()` inside a use case makes "this token expires in
one second" untestable without waiting a second. `TransactionService` exists so a use
case can say "both of these writes, or neither" without knowing what a Postgres client is.

**Mappers** are the anti-corruption layer and the only place in the application that knows
a column is called `display_name`:

```
toDomainUser(row)   row → entity, when a use case needs to *ask* the domain something
toApiUser(row)      row → the JSON the Android app parses
```

`toApiUser` is the single function that builds a user payload, which is what makes
"has a secret leaked into a response?" a question with one place to look.

`media.mapper.js` takes its URL builder as an argument rather than importing it — the
application must not learn that the bytes live in Google Cloud Storage.

### `adapters/` — how it talks to the world

Split the way the Rust services split it.

**`inputs/` — driving.** Things that call us: HTTP controllers, zod validators, route
tables, crons. A controller takes a plain `httpRequest` and returns
`{ statusCode, body, headers }`. No express, no `res`:

```js
login: async (httpRequest) => ok(await useCases.loginUser(httpRequest.body, httpRequest.context)),
```

That is what makes every controller callable from a test with an object literal, and it
is why the cron that sweeps abandoned media is three lines — the work is a use case, and
the cron is the doorbell.

**`service-providers/` — driven.** Things we call, one folder per technology:
`postgres/`, `gcs/`, `jwt/`, `argon2/`, `mail/`, `google/`, `system/`. Each implements a
port and asserts that it did.

Inside `postgres/` the split continues: `data-access/*.db.js` is **SQL only** — no rules,
no branching on business state — and `repositories/*` is the port's exact surface over it:

```js
export function makePostgresUserRepository({ db = userDb } = {}) {
  return delegate(UserRepositoryPort, db);   // builds exactly the port's methods, asserts, returns
}
```

`delegate` narrows deliberately. `user.db.js` also offers `getPasswordHashByEmail`, which
the login use case has no business reaching for through the repository — and a method that
is not on the port cannot quietly become load-bearing.

### `infrastructure/` — the frameworks and the one wiring file

Express, the middleware, the config (the **only** reader of `process.env`), the logger,
and `container.js`.

`container.js` is the composition root: the only file in the codebase that decides which
adapter implements which port.

```js
const userRepository = overrides.userRepository ?? makePostgresUserRepository();
const storage        = overrides.storage        ?? makeGcsStorageService();
const mailer         = overrides.mailer         ?? chooseMailer(config.mail.transport);
```

Nothing imports it except the entry points, and `overrides` is how a test swaps in a fake
without a mocking library.

---

## The dependency rule

```
infrastructure ──> adapters ──> application ──> domain
                                     ▲
                       adapters implement the ports
                       declared here, so the arrow
                       still points inward
```

Enforced by `no-restricted-imports` in `eslint.config.js`, per layer, with messages that
say what to do instead:

```
error  '../../adapters/service-providers/postgres/pool.js' import is restricted.
       application/ depends on its own ports, never on an implementation. Declare what you
       need in application/repositories/ or application/services/, and let
       infrastructure/container.js decide which adapter provides it.
```

Without a rule that fails the build, this is a convention somebody notices in review a
month later — by which time a use case imports `pg` and the structure has stopped paying
for itself.

**One honest exception.** `adapters/service-providers/*` reads
`infrastructure/config` and `infrastructure/logger` directly rather than having them
injected. Both are leaves — frozen data and a logger — and threading them through every
adapter factory would be ceremony without a payoff. The Rust services make the same
trade. Everything else obeys the rule strictly.

---

## One request, end to end

`POST /v1/me/printers`

| # | File | What happens |
|---|---|---|
| 1 | `infrastructure/http/express-app.js` | express receives the request |
| 2 | `…/middleware/request-id.js` | an id is minted and put in async-local storage |
| 3 | `…/middleware/authenticate.js` | the access token is verified **and the session row checked** → `req.user` |
| 4 | `adapters/inputs/http/routes/me.routes.js` | the route matches |
| 5 | `…/validators/profile.validator.js` | zod: is `printerId` a string, is `quantity` 1–999 |
| 6 | `infrastructure/http/http-callback.js` | express `req` → a plain `httpRequest` |
| 7 | `…/controllers/profile/index.js` | calls the use case, wraps the result |
| 8 | `application/use-cases/profile/add-owned-printer.js` | **rules**: is it in the catalog? under the 50-machine cap? the same model twice is a second row |
| 9 | `application/repositories/user.repository.js` | ← the port it depends on |
| 10 | `adapters/…/postgres/repositories/postgres-user.repository.js` | the implementation |
| 11 | `…/postgres/data-access/user.db.js` | the SQL |
| 12 | `application/mappers/user.mapper.js` | row → the JSON the app parses |

Step 8 never learns that Postgres exists. That is the whole point.

---

## Where validation happens — the honest split

Both reference repos validate twice, and so does this one, because they are different
questions:

| Where | Question it answers | Example |
|---|---|---|
| `adapters/inputs/http/validators/` (zod) | Is this a well-formed HTTP request? | `printerId` is a string ≤120 chars; `quantity` is an int 1–999 |
| `domain/entities/` | Is this a valid thing in our world, however it arrived? | a question needs a title and something to answer; only the asker marks it solved, and never with their own answer |

A rule that lives only in a zod schema is a rule a cron job or a message consumer can
bypass. That is exactly why it belongs in the entity. The upload allow-list is written in
both places on purpose: the validator for an immediate 422 naming the field, the entity so
nothing can reach the bucket without it.

---

## Errors

```
DomainError / DomainValidationError      no HTTP status — the domain has never heard of HTTP
            │
            │  translateDomainError()    one map, in application/errors/
            ▼
ApplicationError (httpStatusCode, code, details, expose)
            │
            │  formatError()             one envelope, in adapters/inputs/http/
            ▼
{ "error": { "code": …, "message": …, "details": …, "requestId": … } }
```

Every use case is wrapped in `withDomainErrors`, so a broken invariant arrives at the HTTP
layer already translated. Adding a domain error code means adding **one line** to
`translate-domain-error.js`, not touching a controller.

`expose` separates "the caller did something wrong" (echoed back, with a stable `code` the
app can branch on) from "we broke" (logged in full, answered generically). A Postgres
constraint name is not something an untrusted client gets to see — `pool.js` turns
`23505` into a `ConflictError` before it ever leaves the adapter.

---

## Testing against this shape

- **Unit** — a use case with `Port.createFake({ … })`. No database, no HTTP, no container.
- **Integration** — the real app against a real Postgres (`tests/helpers/app.js` calls the
  same `createApp` the server does). Mocking the pool here would test nothing worth
  testing: the SQL, the keyset paging and the cache headers are the point.
- **Swapping an adapter** — `createContainer({ overrides: { mailer: fakeMailer } })`.

The 50 tests that passed before the restructure pass after it, unchanged except for
import paths. That is the evidence the move changed no behaviour.

---

## The cost, stated plainly

One feature now touches five directories instead of one. Adding "like a post" means a
port method, a use case, a repository method, a `.db.js` query, a controller, a validator
and a route.

That is the price of the dependency rule, and it is the price both Salesmate stacks
already pay. What it buys: use cases testable with fake ports and no database; a domain
that does not move when the schema does; and Postgres swappable by editing
`infrastructure/container.js` and nothing else.

---

## Adding a feature — the checklist

1. `domain/` — does this introduce a new rule or a new kind of thing? Entity or constant first.
2. `application/repositories/` — what does the use case need to ask for? Add it to the port.
3. `application/use-cases/<group>/<verb>-<noun>.js` — one file, one operation, deps injected.
4. `application/use-cases/<group>/index.js` — wire it.
5. `adapters/service-providers/postgres/data-access/*.db.js` — the SQL. **Only** SQL.
6. The repository picks it up automatically via `delegate` once the port names it.
7. `application/mappers/` — if a new shape crosses the boundary.
8. `adapters/inputs/http/validators/` — the request shape.
9. `adapters/inputs/http/controllers/<group>/index.js` — one line.
10. `adapters/inputs/http/routes/*.routes.js` — the path, the middleware, the limiter.
11. `src/rest-service.js` — only if it is a new group.
12. Migrations: `migrations/YYYYMMDDHHMMSS-<verb>-<subject>.js`, one index per file, never
    inlined in a create-table migration.

If step 3 makes you want to import something from `adapters/`, the thing you want is a
port. Add it at step 2.
