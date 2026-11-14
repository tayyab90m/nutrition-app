# @nutrifree/api

NutriFree's REST API: Fastify 5, TypeScript, Prisma, PostgreSQL 16, Redis.

Built on the infrastructure that `fuelio-backend` already proved — zod-validated
env, `buildApp()`/`server.ts` split, one error shape, HTTP-level tests through
Fastify's `.inject()` — with its auth gaps closed (see "What this adds to
Fuelio's auth" below).

## Two rules that outrank everything else here

**1. Every number comes from `@nutrifree/engine`.** No BMR, TDEE, macro split,
safety rail or meal-solver logic is reimplemented in this API. For the same
profile the server's answer is byte-for-byte the client's offline answer, and
`tests/engineParity.test.ts` asserts exactly that with `assert.deepEqual`
against `computeTargets` and `solveDayPlan`. The one piece of arithmetic in
this codebase is grams ÷ 100 × a stored per-100 g amount, when logging a food.

When the weekly check moves calories, `adaptKcal` gives the new figure and
`targetsForKcal` (added to the engine for this) rebuilds the macro split and
fibre around it — so even an adapted target is an engine target.

**2. The app works offline with no account.** The server is sync and
durability, never a gate. `POST /v1/auth/guest` makes a real user row with no
credential, and `POST /v1/auth/upgrade` adds sign-in details to *that same row*
— nothing is copied, so nothing can be dropped on the way. Writes take an
`Idempotency-Key`, so a queue of offline writes can be retried safely.

## Stack

- [Fastify 5](https://fastify.dev/) + TypeScript (strict), run under `tsx`
- [Prisma](https://www.prisma.io/) via `@nutrifree/db`, PostgreSQL 16 + `pg_trgm`
- [zod](https://zod.dev/) for every request body and query
- `@fastify/jwt` for access tokens, `jsonwebtoken` for refresh tokens (separate secret)
- `argon2` (argon2id) for passwords
- `@fastify/helmet`, `@fastify/cors`, `@fastify/cookie`, `@fastify/csrf-protection`, `@fastify/rate-limit`
- `ioredis` for the rate-limit store; falls back to per-process memory with no `REDIS_URL`
- Node's built-in test runner (`node --test`), HTTP-level via `.inject()`

The packages ship as TypeScript source (CLAUDE.md), so relative imports are
**extensionless** (`./body`, never `./body.js`) and the server runs under `tsx`
rather than being compiled to a `dist/` that would have to rewrite every
workspace import.

## Getting it running

```bash
docker compose up -d                   # Postgres 16 + Redis 7, from the repo root
cp apps/api/.env.example apps/api/.env # then fill in the three secrets
echo 'DATABASE_URL="postgresql://nutrifree:nutrifree@localhost:5432/nutrifree?schema=public"' > .env
pnpm db:migrate                        # applies the schema and pg_trgm
pnpm db:seed                           # loads the food table from @nutrifree/data
pnpm api:dev                           # :4000
```

Create the test database once, then run the suite:

```bash
createdb nutrifree_test   # or: psql -c 'CREATE DATABASE nutrifree_test OWNER nutrifree;'
pnpm api:test             # resets TEST_DATABASE_URL, migrates, seeds, runs 88 tests
```

> **On this machine `docker compose` does not work.** The `docker-compose` on
> PATH is v1.29.2 running under Python 3.14, which removed the `pipes` module
> it imports, and both `docker compose` and `podman compose` shell out to it.
> `docker-compose.yml` itself is fine — it needs a working Compose v2. Until
> one is installed, the same two containers by hand:
>
> ```bash
> podman run -d --name nutrifree-postgres -e POSTGRES_USER=nutrifree \
>   -e POSTGRES_PASSWORD=nutrifree -e POSTGRES_DB=nutrifree -p 5432:5432 \
>   -v nutrifree-postgres:/var/lib/postgresql/data postgres:16-alpine
> podman run -d --name nutrifree-redis -p 6379:6379 \
>   -v nutrifree-redis:/data redis:7-alpine redis-server --appendonly yes
> ```

`pnpm test` at the repo root runs this suite too, but **skips it with a notice
when `TEST_DATABASE_URL` is unset** — someone working on the web app has no
reason to have Postgres running, and failing the whole monorepo for that would
be wrong. `pnpm api:test` is the one that insists.

## Project layout

```
src/
  app.ts                   buildApp(): plugins then routes, exported for tests
  server.ts                 .listen() + graceful shutdown with a 10s deadline
  config/env.ts              zod-validated env; throws EnvError rather than booting
  plugins/
    prisma.ts                decorates fastify.prisma, disconnects on close
    errorHandler.ts           every failure -> {error:{message,statusCode,code?}}
    security.ts                helmet, CORS allowlist, cookies, CSRF, both rate limiters
    auth.ts                     @fastify/jwt (cookie or bearer), authenticate/optionalAuth
    idempotency.ts               records a write's response, replays it on the same key
  modules/
    health/                   /health (liveness) and /ready (Postgres + Redis)
    auth/                      guest, register, upgrade, login, refresh, logout, sessions
    profile/                    profile CRUD + onboarding step/complete + regions
    targets/                     compute, adapt, latest, history (append-only)
    plans/                        generate (1 or 3 tiers), get, list, swap
    logs/                          food logs by foodId+portion or free text
    foods/                          pg_trgm search, by id, by barcode
    weighins/                        one per calendar day; moves the profile weight
    privacy/                          GDPR export, account deletion, consent log
  utils/
    errors.ts                 AppError and the 400/401/403/404/409/422 subclasses
    hash.ts                    argon2id passwords, SHA-256 token hashes, safeEqual
    tokens.ts                   refresh sign/verify on its own secret, duration parsing
    counters.ts                  fixed-window counter: Redis, or memory with no REDIS_URL
    logging.ts                    pino options with PII redaction
    pagination.ts                  page/limit schema + meta, shared by list endpoints
tests/
  env.test.ts               refuses to boot: missing/short/reused secret, CORS "*" in prod
  auth.test.ts               guest, register, login, cookies, per-device logout, upgrade
  refresh.test.ts             rotation, reuse detection, two devices refreshing in parallel
  authorization.test.ts        user A cannot read or write one row of user B's
  engineParity.test.ts          API numbers == engine numbers, exactly; safety rails
  security.test.ts               helmet headers, 429, CSRF, idempotency, no stack traces
  domain.test.ts                  profile, targets, plans, swap, foods, logs, weigh-ins
  privacy.test.ts                  export, deletion cascade, consent log survives it
```

## Endpoints

All under `/v1`, per PLAN.md §11. `/health` and `/ready` sit outside it: they
are about the process, not the API contract.

| Method | Path | Notes |
| --- | --- | --- |
| `POST` | `/v1/auth/guest` | a real account with no credential; first-class |
| `POST` | `/v1/auth/register` | argon2id; tighter rate limit |
| `POST` | `/v1/auth/upgrade` | guest → account, same user id, no data moved |
| `POST` | `/v1/auth/login` | one message for wrong password and unknown email |
| `POST` | `/v1/auth/refresh` | rotates; a replayed token ends the session |
| `POST` | `/v1/auth/logout` / `/logout-all` | one device, or all of them |
| `GET` | `/v1/auth/me`, `/v1/auth/sessions` | `DELETE /sessions/:id` ends one device |
| `GET` | `/v1/auth/csrf` | a fresh CSRF token for a reloaded PWA |
| `GET` | `/v1/onboarding/regions` | PK and GB, no account needed |
| `POST` | `/v1/onboarding/step` | validates answers, says what is still missing |
| `POST` | `/v1/onboarding/complete` | profile + first target in one call |
| `GET`/`PUT`/`PATCH` | `/v1/profile` | returns the engine's safety assessment with it |
| `POST` | `/v1/targets/compute` | `?persist=false` to answer without appending |
| `POST` | `/v1/targets/adapt` | weekly check from real weigh-ins |
| `GET` | `/v1/targets/latest`, `/v1/targets` | append-only history |
| `POST` | `/v1/plans/generate` | `?tier=` for one, omit for all three |
| `GET` | `/v1/plans`, `/v1/plans/:id` | scoped to the caller |
| `POST` | `/v1/plans/:id/swap` | `{slot}`; the engine re-closes the calorie gap |
| `POST`/`GET` | `/v1/logs`, `DELETE /v1/logs/:id` | `foodId`+`portion`, `recipeId`+`servings`, or free text |
| `GET` | `/v1/foods/search?q=` | foods *and* recipes, kept in separate arrays; `kind=`, `region=` |
| `GET` | `/v1/foods/:id`, `/v1/foods/recipes/:id`, `/v1/foods/barcode/:ean` | public data, still rate limited |
| `POST`/`GET` | `/v1/weigh-ins`, `DELETE /v1/weigh-ins/:id` | one row per calendar day |
| `GET` | `/v1/privacy/export` | one JSON document, as an attachment |
| `POST`/`GET` | `/v1/privacy/consent` | PLAN.md §14 consent trail |
| `DELETE` | `/v1/privacy/account` | needs `{"confirm":"DELETE MY ACCOUNT"}` |

Every error, from a zod failure to a 500, comes back as:

```json
{ "error": { "message": "...", "statusCode": 422, "code": "safety-rails" } }
```

A 500 never carries a stack trace or a path; those stay in the log.

## What this adds to Fuelio's auth

| Gap | What is here now |
| --- | --- |
| One `User.refreshTokenHash`, so a phone login killed the desktop | A `sessions` table, one row per device, each owning its own chain of `refresh_tokens` |
| No reuse detection | A rotated token presented again revokes that session and only that session (`revokedReason: "reuse-detected"`) |
| No guest identity | `kind: guest` users, upgraded in place |
| No rate limiting | Per IP (global, `@fastify/rate-limit`) **and** per identity (a second fixed-window counter), both Redis-backed when `REDIS_URL` is set |
| No helmet; `CORS_ORIGIN` defaulting to `*` | `@fastify/helmet`, and env validation that **refuses to boot** with `CORS_ORIGIN="*"` and `NODE_ENV=production` |
| Tokens in the response body | httpOnly `SameSite=Lax` cookies by default, with double-submit CSRF; the body only when a client passes `tokenDelivery: "body"` |
| No idempotency | `Idempotency-Key` on writes; same key + same body replays, same key + different body is a 409 |
| bcrypt | argon2id (19 MiB, t=2, p=1); any bcrypt row is re-hashed on next successful login |
| Logs could carry PII | pino `redact` over tokens, cookies, email, password and the whole profile (it is health data) |

CSRF is enforced on cookie-authenticated writes only. A request carrying a
bearer token read that token from somewhere a cross-site form cannot, so the
double-submit check buys nothing there and would break non-browser clients.

Two secrets, not one: `env.ts` refuses to boot if `JWT_SECRET` and
`JWT_REFRESH_SECRET` match, because then an access token would verify as a
refresh token. There is a test for it.

## Database

Schema, migrations and the seed live in [`packages/db`](../../packages/db).
Tables: `users`, `credentials`, `sessions`, `refresh_tokens`, `profiles`,
`targets` (append-only), `plans` + `plan_meals`, `food_logs`, `weigh_ins`,
`foods` + `food_nutrients` + `food_portions`, `idempotency_keys`,
`consent_log`.

- Nutrients are stored per 100 g against **USDA nutrient ids** (1008 kcal,
  1003 protein, 1004 fat, 1005 carbohydrate), per CLAUDE.md.
- `pg_trgm` backs food search, with a GIN index on `foods."canonicalName"`.
  Search uses `word_similarity`, not `similarity`: "chiken" scores 0.5 against
  "Chicken breast, cooked" where whole-string similarity scores 0.22 and finds
  nothing.
- **pgvector is not used.** Nothing needs embeddings until the LLM work, and it
  would mean leaving the `postgres:16-alpine` image.
- The recipe pool is deliberately *not* in the database. The API imports
  `ALL_RECIPES` from `@nutrifree/data` exactly as the client does, so there is
  one pool and it cannot drift. What Postgres holds is the per-100 g food
  table, which is what the USDA / Open Food Facts import will grow into.
  `GET /v1/foods/search` therefore answers from both: Postgres for foods,
  memory for recipes. The two come back in **separate arrays**, because a
  food's nutrition is per 100 g and a recipe's is per serving — merging them
  would invite a client to divide by 100 and be quietly wrong. A recipe
  carries `servingGrams`, summed from its ingredients, so a portion can still
  be shown as a weight, and `POST /v1/logs` takes `recipeId` + `servings`.
- Multi-row writes are wrapped in `prisma.$transaction`: three tiers either all
  land or none do, and a swap replaces a plan's meals atomically.

## Tests

88 tests, all HTTP-level through `.inject()` against a real Postgres.
`tests/testEnv.ts` points `DATABASE_URL` at `TEST_DATABASE_URL` and **refuses
to run if the two are equal** — the test database is wiped on every run, and a
suite that wipes a developer's own data is worse than no suite.

The ones worth knowing about:

- **`authorization.test.ts`** — Alice is handed Bob's real plan, log, weigh-in
  and target ids and refused each one, and after every attempt Bob's rows are
  checked to be unchanged. Anything she does not own answers **404, not 403**:
  a 403 would confirm the row exists. It also sweeps 15 routes with no token.
- **`engineParity.test.ts`** — four profiles, including one that hits the
  1,200 kcal floor, `deepEqual` against `computeTargets`; a plan `deepEqual`
  against `solveDayPlan` down to the shopping list; and the safety rails
  returning 422 with **nothing written**, so no target can surface later.
- **`refresh.test.ts`** — rotation, a replay that revokes the family (and kills
  the honest token too: we cannot tell thief from victim, so neither wins), two
  devices refreshing three rounds each independently, and a check that the raw
  token is never stored.
- **`env.test.ts`** — runs with no database, because the refusal must happen
  before anything connects.

## Still to come

Not in this workstream, and deliberately so:

- Wiring `apps/web` to this API. The backend lands standalone and proven;
  connecting the client is its own step, so the redesign and the API are never
  half-merged into each other. When it comes, Fuelio's axios interceptor (one
  shared refresh call, concurrent requests queued behind it, a single "session
  expired" notice) is the pattern to copy.
- `WS /v1/chat` and the LLM coach — phase 1 uses no LLM.
- Photo and barcode *logging* (the barcode lookup endpoint exists; there is
  nothing with barcodes in the seed table yet).
- The USDA / Open Food Facts import at scale, and the BullMQ workers for it.
- Email verification and password reset.
