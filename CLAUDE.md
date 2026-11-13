# NutriFree — Claude Code project instructions

Free, installable (PWA) nutrition coach. Chat-style onboarding → body scan (on-device) → confirm height/weight → goal → three meal plans priced for the user's budget (Economic / Medium / Premium) → full guide for gain / lose / shape. Totally free for users; marginal cost per user must stay near zero.

Read `PLAN.md` before any non-trivial change. It is the source of truth for product scope, architecture, data model, formulas and roadmap.

## Stack (do not swap without updating PLAN.md)

- Monorepo: Turborepo + pnpm
- `apps/web` — Next.js 15 (App Router), React 19, TypeScript, Tailwind, shadcn/ui, TanStack Query, Zustand, Serwist (PWA / service worker), Dexie (IndexedDB)
- `apps/api` — NestJS (TypeScript), REST + WebSocket gateway for chat, BullMQ workers
- `packages/engine` — pure TypeScript nutrition math (BMR, TDEE, goal adjustment, macro split) and the 3-tier meal solver. No I/O, no framework imports, 100% unit-tested. Shared by web (offline) and api.
- `packages/db` — Prisma schema + migrations, PostgreSQL 16 with pgvector and pg_trgm
- `packages/ui` — shared components; `packages/i18n` — translations
- Redis (cache, rate limits, BullMQ), Cloudflare R2 (opt-in photos), Auth.js (magic link + Google/Apple; guest mode first)
- On-device ML in the browser: MediaPipe Pose / TF.js MoveNet, ONNX Runtime Web (BMI model), ZXing-wasm (barcodes). Photos never leave the device by default.
- LLM behind one `LLMProvider` interface. Phase 1 uses NO LLM. Onboarding is a scripted state machine.

## Engineering rules

- TypeScript strict everywhere. No `any` in `packages/engine`.
- Every formula in `packages/engine` has a unit test with hand-computed expected values (Vitest).
- The LLM never computes or changes calorie/macro targets. It calls engine tools (`get_targets`, `swap_meal`, `log_food`, `explain`) and phrases results.
- Never show a single number from a photo scan; always a range, always ask the user to confirm.
- Calorie floors: 1,200 kcal (female) / 1,500 kcal (male). Safety rails for under-18, pregnancy, eating-disorder history, BMI < 17 → stop prescribing numbers, recommend a professional.
- All nutrient values stored per 100 g. USDA nutrient ids are the key.
- Writes are idempotent (idempotency key) so offline retries are safe.
- PWA must keep Lighthouse PWA score 100; run Lighthouse CI on `apps/web`.
- Food data sources: USDA FoodData Central (public domain), Open Food Facts (ODbL — merged food DB must be published under ODbL; user data kept separate), national food tables. No paid nutrition APIs.
- No ads, no trackers in the coach flow. PostHog self-hosted only.
- Tone of all coach copy: warm, direct, short sentences, no shaming, health and strength over appearance.

## Commands (once scaffolded)

- `pnpm install`
- `pnpm dev` — web on :3000, api on :4000
- `pnpm test` — Vitest across packages
- `pnpm db:migrate` / `pnpm db:seed`
- `pnpm import:usda` / `pnpm import:off` — food database ingestion
- `docker compose up -d` — local Postgres (pgvector) + Redis

## Current phase

Phase 0 — Foundation (see PLAN.md → Roadmap → "First week, concretely"). Start by scaffolding the monorepo and `packages/engine` with tests.
