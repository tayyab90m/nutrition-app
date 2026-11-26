# NutriFree architecture and project instructions

NutriFree is a free, installable nutrition coach. New onboarding requires linking an email to a browser session. The dashboard fetches saved state through the API when opened. NutriFree requires an internet connection. Keep account data in PostgreSQL and browser memory for the active view. Browser storage retains only device session state and interface preferences. A new browser can recover the same plan and progress with a one-time email code, then gets its own device session. Keep marginal cost per user near zero and keep the coach free of ads and trackers. Analytics, if introduced, use self-hosted PostHog.

Read this file before non-trivial changes. Update it when changing the architecture or product scope. See the [frontend guide](apps/web/README.md) and the [backend guide](apps/api/README.md) for setup, app flow and deployment.

## Architecture

- The pnpm and Turborepo workspace uses strict TypeScript. Use extensionless relative imports because workspace packages ship as TypeScript source.
- `apps/web` uses Next.js 15 App Router, React 19, Tailwind, Zustand and Serwist. Scripted onboarding, planning and logging run in the browser. Zustand selectors must return stable references. Select stored values and derive arrays or objects separately.
- `apps/api` uses Fastify 5. The REST API provides identity, persistence and account sync. Guests can upgrade in place, and retryable writes use idempotency keys. Session renewal rotates refresh tokens and permits a short retry only for the same renewal ID. Tabs sharing a browser session coordinate renewal with Web Locks where available.
- `packages/engine` owns nutrition formulas and meal solving. The browser and API share this deterministic package. Keep it free of I/O, framework imports and `any`. Cover every formula with hand-computed Vitest expectations. The API parity tests verify that its outputs match the engine.
- `packages/data` provides regional recipes, prices and seed foods. It can import engine types. The engine remains independent and receives recipe pools as inputs.
- `packages/db` owns the Prisma schema and migrations for PostgreSQL 16 with `pg_trgm` search. Core data includes users, device sessions, profiles, target history, plans and meals, food logs, weigh-ins, and consent records. Redis can share rate limits across API instances.

## Nutrition and safety

- The engine derives TDEE from resting energy and activity. It uses Mifflin–St Jeor or Katch–McArdle when body-fat data is available, then applies goal adjustments, calorie floors and macro targets. See [body.ts](packages/engine/src/body.ts), [activity.ts](packages/engine/src/activity.ts) and [targets.ts](packages/engine/src/targets.ts) for formulas and constants.
- Calorie floors are 1,200 kcal for women and 1,500 kcal for men. For users under 18, pregnancy or breastfeeding, diabetes, eating-disorder history or BMI below 17, withhold prescribed numbers and recommend a professional.
- Keep Economic, Medium and Premium as distinct choices. Prioritize each tier's dishes for mains where dietary rules allow. Economic and Medium use ceilings of 70% and 100% of stated daily spend. Premium aims for at least 150%. Compare assembled day costs, retain protein when saving money and disclose unmet targets. The solver aims for calories within 5% and protein within 10 g.
- Serve dedicated menus for Pakistan, the United Kingdom, Saudi Arabia and Japan. Disclose the source catalog and its currency for countries using a fallback. Plans include breakfast, lunch, dinner and one snack. The optional daily meal rotation remembers the last menu per tier and avoids repeating those dishes when the solver has alternatives. Seed nutrition and ingredient prices are estimates. Juice portions use a maximum of 150 mL per day, with whole fruit available as an alternative.
- Store nutrients per 100 g keyed by USDA nutrient ID. Use USDA FoodData Central, Open Food Facts and national food tables. Publish a merged Open Food Facts database under ODbL and keep it separate from user data. Avoid paid nutrition APIs.
- The dashboard logs catalog meals and individual foods and can reuse past portions. The Meals page turns the selected plan into an aisle-grouped grocery checklist stored on the device. Explain BMI as a screening measure. Meal labels use the plan, calorie targets and food preferences. Keep coach copy warm, short and direct. Emphasize health and strength.

## Planned work

Phase 1 uses scripted onboarding and zero LLM calls. Pending work includes food data imports, barcode and photo logging, and localization. Body scanning uses browser-local pose detection. Keep scan photos and landmarks in browser memory. Any future measurement estimates must be shown as ranges and confirmed by the user.

Future chat can use `WS /v1/chat` and a shared `LLMProvider` interface. The model can call tools such as `get_targets`, `swap_meal`, `log_food` and `explain`. All calorie and macro computation stays in the engine.

## Workspace checks

Use Node 20+ and the pnpm version pinned in `package.json`. Run `pnpm install`, `pnpm typecheck` and `pnpm test` from the repository root. For the database-backed suite, follow the [backend test setup](apps/api/README.md#tests).
