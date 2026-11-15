# NutriFree — Claude Code project instructions

Free, installable (PWA) nutrition coach. Chat-style onboarding → body scan (on-device) → confirm height/weight → goal → three meal plans priced for the user's budget (Economic / Medium / Premium) → full guide for gain / lose / shape. Totally free for users; marginal cost per user must stay near zero.

Read `PLAN.md` before any non-trivial change. It is the source of truth for product scope, architecture, data model, formulas and roadmap.

## Stack (do not swap without updating PLAN.md)

- Monorepo: Turborepo + pnpm
- `apps/web` — Next.js 15 (App Router), React 19, TypeScript, Tailwind, shadcn/ui, TanStack Query, Zustand, Serwist (PWA / service worker), Dexie (IndexedDB)
- `apps/api` — Fastify 5 (TypeScript), REST under `/v1`; WebSocket gateway for chat and BullMQ workers still to come. Built on `fuelio-backend`'s proven infrastructure rather than scaffolded from scratch; PLAN.md §9 always treated the framework as swappable.
- `packages/engine` — pure TypeScript nutrition math (BMR, TDEE, goal adjustment, macro split) and the 3-tier meal solver. No I/O, no framework imports, 100% unit-tested. Shared by web (offline) and api.
- `packages/data` — seed content, no I/O: regional recipe pools (PK, GB) with per-serving cost, region/currency definitions, and a seed food table stored per 100 g. Depends on `engine` for types; `engine` must never depend on it. Replaced source by source as the real DB and importers land.
- `packages/db` — Prisma schema + migrations, PostgreSQL 16 with pg_trgm. pgvector is deferred until the LLM work needs embeddings; it would mean leaving the `postgres:16-alpine` image.
- `packages/ui` — shared components; `packages/i18n` — translations
- Redis (cache, rate limits, BullMQ), Cloudflare R2 (opt-in photos), Auth.js (magic link + Google/Apple; guest mode first)
- On-device ML in the browser: MediaPipe Pose / TF.js MoveNet, ONNX Runtime Web (BMI model), ZXing-wasm (barcodes). Photos never leave the device by default.
- LLM behind one `LLMProvider` interface. Phase 1 uses NO LLM. Onboarding is a scripted state machine.

## Engineering rules

- TypeScript strict everywhere. No `any` in `packages/engine`.
- Relative imports inside packages are **extensionless** (`./body`, not `./body.js`). The packages ship as TypeScript source and webpack will not resolve a `.js` specifier onto a `.ts` file.
- Zustand selectors must return stable references. Selecting a freshly built array or object (`s.logs.filter(...)`) hands `useSyncExternalStore` a new snapshot every render and React throws "maximum update depth exceeded" — select the stable value and derive in `useMemo`.
- Every formula in `packages/engine` has a unit test with hand-computed expected values (Vitest).
- The LLM never computes or changes calorie/macro targets. It calls engine tools (`get_targets`, `swap_meal`, `log_food`, `explain`) and phrases results.
- Never show a single number from a photo scan; always a range, always ask the user to confirm.
- The three price tiers must stay three real choices. The solver draws main meals from each tier's own dishes, treats the economic and medium budgets as ceilings but the premium one as a floor, and never trades protein away to save money. Tell the user plainly when a target is out of reach instead of quietly serving cheaper food.
- Calorie floors: 1,200 kcal (female) / 1,500 kcal (male). Safety rails for under-18, pregnancy, eating-disorder history, BMI < 17 → stop prescribing numbers, recommend a professional.
- All nutrient values stored per 100 g. USDA nutrient ids are the key.
- Writes are idempotent (idempotency key) so offline retries are safe.
- PWA must keep Lighthouse PWA score 100; run Lighthouse CI on `apps/web`.
- Food data sources: USDA FoodData Central (public domain), Open Food Facts (ODbL — merged food DB must be published under ODbL; user data kept separate), national food tables. No paid nutrition APIs.
- No ads, no trackers in the coach flow. PostHog self-hosted only.
- Tone of all coach copy: warm, direct, short sentences, no shaming, health and strength over appearance.

## Commands

Working now:

- `pnpm install`
- `pnpm dev` — web on :3000
- `pnpm test` — 188 tests (63 engine, 37 data, 88 api). The API suite needs a database and skips with a notice when `TEST_DATABASE_URL` is unset.
- `pnpm typecheck` / `pnpm build`
- `pnpm --filter @nutrifree/web build && pnpm --filter @nutrifree/web start` — production build, the only way to exercise the service worker (Serwist is disabled in dev)
- `docker compose up -d` — local Postgres 16 + Redis 7. **Broken on this machine:** the `docker-compose` on PATH is v1.29.2 under Python 3.14, which removed the `pipes` module it imports. `apps/api/README.md` has the two `podman run` commands to use instead.
- `pnpm db:migrate` (applies pending migrations, non-interactive) / `pnpm db:seed` / `pnpm db:reset`; `pnpm db:migrate:new` authors a migration. These read `DATABASE_URL` from the **repo-root** `.env`: Prisma itself only looks inside `packages/db`, so the scripts load it first.
- `pnpm api:dev` — API on :4000; `pnpm api:test` — the API suite, insisting on a database

Not built yet:

- `pnpm import:usda` / `pnpm import:off` — food database ingestion

## Current phase

Phase 1 MVP, web-first. Done: monorepo, `packages/engine` (+63 tests), `packages/data` (+37 tests), `apps/web` — scripted chat onboarding, targets, three budget-tiered plans for PK and GB, shopping list, the four guides, text food logging, weekly weigh-in, PWA shell that works offline — and `apps/api` + `packages/db` (+88 HTTP-level tests): guest and registered auth with per-device sessions and refresh-token reuse detection, profile, targets, plans and swap, logs, pg_trgm food search, weigh-ins, GDPR export/delete with a consent log.

Not built yet: wiring `apps/web` to the API (deliberately a separate step, so the UI redesign and the API are never half-merged into each other), the USDA/Open Food Facts import, barcode and photo logging, the body scan, the LLM coach and `WS /v1/chat`, i18n.

Two rules the API is built around, and must stay built around:
- **Every number comes from `packages/engine`.** The API never computes a target a second way; `apps/api/tests/engineParity.test.ts` asserts its answers equal the engine's exactly, which is what the offline client shows.
- **The app works with no account.** The server is sync and durability, never a gate. Guests are real users who upgrade in place, and writes take an idempotency key so offline retries are safe.
