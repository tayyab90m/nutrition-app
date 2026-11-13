# NutriFree

A free, installable (PWA) nutrition coach. Chat-style onboarding, three budget-tiered meal plans, and full guides for gaining, losing and shaping.

- `PLAN.md` — full product and technical plan (scope, architecture, formulas, roadmap)
- `CLAUDE.md` — instructions Claude Code reads automatically when working in this repo

## Run it

Prerequisites: Node 20+, pnpm 9+.

```bash
pnpm install
pnpm dev          # web on http://localhost:3000
```

```bash
pnpm test         # 97 unit tests across engine and data
pnpm typecheck
```

The service worker only runs in a production build:

```bash
pnpm --filter @nutrifree/web build
pnpm --filter @nutrifree/web start
```

## What works today

A new user in Pakistan or the UK can finish onboarding in under three minutes and get:

- their BMR, TDEE, calories and macros, each explaining itself on tap
- three full-day meal plans — economic, medium and premium — in local currency, with a shopping list grouped by aisle, and "not this" to swap a dish out
- the matching goal guide
- text food logging against a calorie ring, and a weekly weigh-in that checks their pace

It all runs on-device: no account, no API, no network after the first load.

## Layout

| Package | What it is |
| --- | --- |
| `apps/web` | Next.js 15 PWA — the whole app today |
| `packages/engine` | Pure nutrition math and the 3-tier meal solver. No I/O, no framework imports, fully unit-tested |
| `packages/data` | Seed content: regional recipe pools, regions and currencies, a per-100 g food table |

`apps/api`, `packages/db` and the open-data importers are still to come; see PLAN.md §13.

## Not medical advice

NutriFree gives general nutrition information. It refuses to prescribe calorie targets to under-18s, during pregnancy or breastfeeding, with diabetes, with a history of disordered eating, or below BMI 17 — it points to a professional instead.
