# NutriFree — Product & Technical Plan

As of 2026-11-13. Live, editable copy: https://claude.ai/artifact/3A4umuijshUcFNZfSH8ZrH

## 1. Vision & positioning

NutriFree (working name) is a free, installable web app that talks to the user like a coach: scan your body, confirm height and weight, pick a goal, and get three meal plans priced for your budget, plus a full guide to gaining, losing or shaping.

**Who it is for.** Anyone with a phone, anywhere in the world, who cannot or will not pay $10–15/month for MyFitnessPal, Cal AI or Noom. The paywall in those apps sits on the exact features people want most: AI photo logging, personalised plans, and coaching. We give those away.

**Why it wins.**
- Zero paywall, zero ads on the core flow.
- Budget-aware meals: no major app plans food by what the user can afford; the Economic / Medium / Premium tiers are the differentiator.
- Conversational, not form-based.
- Global by default: packaged products worldwide plus local staple foods, with regional pricing.
- PWA: install from the browser, works offline, no app-store tax.

**What it is not.** Not medical advice. Every plan carries a note to consult a doctor for medical conditions, pregnancy, under-18s, or BMI outside 16–40.

## 2. Market scan

Every leader monetises the same way: free logging, paid AI and coaching. Cal AI proved demand for "snap a photo" nutrition — 15M+ downloads and ~$30–40M annual revenue before MyFitnessPal acquired it in late 2025. Nobody gives that away free with a budget layer on top.

| App | Model | Strength | Gap we exploit |
| --- | --- | --- | --- |
| MyFitnessPal | Freemium, ~$20/mo | Biggest crowd DB, device sync | Scan + macros paywalled; noisy data |
| Cal AI (now MFP) | Trial → paywall | Photo → calories, ~90% claimed | Core feature paid; no planning or budget |
| Cronometer | Freemium | Verified micronutrients | Clinical UI, no coaching |
| Noom | ~$70/mo | Psychology coaching | Expensive, US-centric |
| YAZIO / Lifesum | Freemium | Clean design, recipes | Plans paywalled |
| Fitia | Freemium | Verified DB, AI logging, LatAm | Regional; plans paid |
| MacroFactor | Subscription | Adaptive TDEE | No free tier |
| Bodilab | Freemium | Body-fat % from a photo | Niche; no nutrition |

Trends: verified data over crowd data; AI logging by photo, voice and text; "AI coaching" judged on usefulness. Photo logging is only ~30% of logged calories even at Cal AI — barcode and text must be first-class.

Positioning: "The free AI nutrition coach that plans meals you can actually afford."

## 3. Core user journey (under 3 minutes, no account)

1. Welcome — name (optional), language. Guest session local; sign-in offered at the end.
2. Body scan — full-body photo or skip. On-device pose estimation; silhouette with landmarks shown.
3. Assumption — "You look about 172 cm and 78 kg, medium frame. Right?" Always a range.
4. Confirm height & weight + age, sex, activity (4 options), dietary rules (halal, vegetarian, allergies).
5. Goal — Gain / Lose / Shape / Just eat healthier (maintenance).
6. Budget & region — country auto-detected; daily food spend in local currency calibrates tiers.
7. Your numbers — BMI, body-fat range, BMR, TDEE, daily kcal + macros, each with a one-line explanation.
8. Three meal plans — Economic / Medium / Premium, same kcal & macros, different ingredients and cost. Full day + shopping list + daily cost. Swaps per meal.
9. Guideline — the matching guide opens.
10. Daily loop — chat feed: log by photo / barcode / voice / text; weekly weigh-in; calories adapted every 7 days.

Every step has a skip; defaults come from population averages for country, sex, age and are labelled "estimate".

## 4. Body scan

An estimator producing a starting assumption, never a measurement. Three stages:

| Stage | Technique | Runs where | Output | Accuracy |
| --- | --- | --- | --- | --- |
| 1 (MVP) | MediaPipe Pose / TF.js MoveNet landmarks; shoulder-hip, waist-height ratios | Browser; photo never leaves device | Frame size, shape class, rough waist-to-height | Shape reliable; height/weight needs user-stated height |
| 2 | BMI regression from full-body image (open-source Digital Scale model, 84k images) | Browser via ONNX Runtime Web | BMI ± range | ~9% mean error in literature |
| 3 | Body-fat % regression fine-tuned on consented photos + confirmed weights | Server, opt-in | Body-fat range, lean mass | ~5% MAPE controlled; worse in the wild |

Rules: on-device by default; upload only with explicit opt-in and deletion on request; never a single number; height is the anchor; monthly re-scans become the progress feature; poor photo → coach explains what to fix or skips.

## 5. Nutrition engine (deterministic, auditable)

**BMR (Mifflin-St Jeor):** `BMR = 10·w_kg + 6.25·h_cm − 5·age + s`, s = +5 male / −161 female. With body-fat known use Katch-McArdle: `370 + 21.6 · lean_mass_kg`.

**TDEE** = BMR × activity: sedentary 1.2, light 1.375, moderate 1.55, active 1.725, athlete 1.9.

| Goal | Daily kcal | Protein | Fat | Carbs | Pace |
| --- | --- | --- | --- | --- | --- |
| Lose | TDEE − 15–20% (floor 1,200 F / 1,500 M) | 1.8–2.2 g/kg | 25% | remainder | 0.5–1% BW/week |
| Gain | TDEE + 10–15% | 1.6–2.0 g/kg | 25–30% | remainder | 0.25–0.5 kg/week |
| Shape (recomp) | TDEE ± 0, or −5–10% if BF > 20% M / 28% F | 2.0–2.4 g/kg | 25% | remainder | waist down, strength up |
| Maintain | TDEE | 1.4–1.6 g/kg | 30% | remainder | stable |

Fibre 14 g / 1,000 kcal; water 35 ml/kg; sodium ≤ 2,300 mg. Weekly check: if 7-day trend is off by > 50% of target, move kcal by 100–150.

**Three tiers** — greedy + swap constraint solver over a recipe pool; hits kcal ±5%, protein ±10 g:

| Tier | Cost vs stated daily spend | Ingredient pool | Example (Pakistan, 2,200 kcal) |
| --- | --- | --- | --- |
| Economic | ≤ 70% | lentils, eggs, rice, atta, seasonal veg, milk, peanuts, chicken thigh | daal-chawal, anda paratha, chana salad, banana + milk |
| Medium | 100% | + chicken breast, yogurt, oats, fruit variety, fish weekly | chicken karahi + roti, oats + fruit, yogurt bowl |
| Premium | ≥ 150% | + beef/fish/salmon, nuts, olive oil, whey, berries | grilled fish, quinoa bowl, Greek yogurt + almonds, shake |

Recipes carry cost per serving by region, cuisine tag, dietary flags. LLM only phrases the plan and explains swaps.

**Rules the solver learned the hard way** (each one was a bug first):

- *Main meals come from the tier's own dishes.* Left to scoring alone, a low protein target makes the cheapest dishes win in all three tiers and medium comes out identical to economic. Breakfast and snacks may still come from any tier at or below.
- *Economic and medium budgets are ceilings; premium is a floor.* Premium is "≥150% of stated spend" — capping it at 150% means it can never buy premium ingredients.
- *Cost is compared on the assembled day, never per serving.* A dish that is cheap per portion but needs 2.25 of them is not cheap.
- *Saving money must never cost protein the day already had.* The "stay inside the protein window" guard does nothing once the window is out of reach, and without this rule the economic tier quietly becomes the cheapest pile of carbohydrate.
- *Protein is fitted symmetrically.* Closing only the under-target side overshoots instead.
- *When a target cannot be met, say so.* The plan reports `withinStatedBudget`, `withinKcalTolerance` and `withinProteinTolerance`, and the UI prints the shortfall rather than hiding it behind cheaper food.

## 6. Goal guidelines (content to ship)

**Gain:** 10–15% surplus, 0.25–0.5 kg/week; protein 1.6–2.0 g/kg over 4–5 eatings; calorie-dense whole foods; liquid calories; resistance training 3–4×/week with progressive overload; 7–9 h sleep; weekly averages; +150–200 kcal if no gain in 2 weeks; mistakes: skipping breakfast, junk, cardio-heavy, quitting week 3.

**Lose:** 15–20% deficit, never below floors; protein 1.8–2.2 g/kg, fibre 25–35 g; volume eating; 8–10k steps + 2–3 strength sessions; sleep/stress; plateaus every 4–6 weeks → 1-week diet break; waist + photos monthly; mistakes: all-or-nothing, cutting food groups, weekend blowouts.

**Shape:** maintenance (small deficit if BF high), protein 2.0–2.4 g/kg; structured training 3–5×/week, 10–20 hard sets/muscle/week; 20–40 g protein within 2 h post-training; markers: strength, waist-to-height, scan silhouette; cardio 2×/week; 8–12 weeks to see change; mistakes: chasing scale, low protein, program-hopping, no deloads.

**Safety rails:** under 18, pregnant/breastfeeding, diabetic, ED history, BMI < 17 → no prescribed numbers, recommend a professional. No shaming; health and strength over appearance.

## 7. Conversational UI

- One question per message; quick-reply chips; keyboard always available.
- Rich cards in the thread: slider, goal cards, meal-plan tabs, progress chart, scan silhouette.
- Compact profile injected into every LLM call, never the whole history.
- Hybrid: scripted state machine for onboarding; LLM for open questions, swaps, rephrasing.
- Voice via Web Speech API. i18n: Urdu, Hindi, Arabic, Spanish, French at launch.
- Tap-to-explain on every number.
- Guardrails: LLM cannot change targets; medical/self-harm topics → fixed response + resources.
- LLM: Haiku-class or open model (Llama/Qwen via Groq or self-hosted vLLM), strict JSON tools `get_targets`, `swap_meal`, `log_food`, `explain`; ~1,500 tokens/turn; scripted fallback when API down.

## 8. Page map

| Route | Page | Contents |
| --- | --- | --- |
| `/` | Coach (home) | Chat, chips, today's kcal ring + macros, log by photo/barcode/voice/text |
| `/plan` | My plan | Tier, 7-day calendar, swaps, shopping list by aisle, daily cost, switch tier |
| `/scan` | Body scan | Camera guide, landmark overlay, scan history, waist-to-height trend |
| `/progress` | Progress | Weight trend (7-day avg), measurements, photos, streak, weekly review |
| `/learn` | Guides | Gain / Lose / Shape + articles, "ask the coach about this" |
| `/foods` | Food & recipes | Search global DB, barcode, recipe detail with cost, community recipes |
| `/me` | Profile & settings | Body data, goal, allergies, budget, units, language, export, delete |

Other features: water tracker + push reminders; optional fasting timer; grocery price crowd-sourcing; household mode (2–6 people); restaurant menu mode; share card; CSV / Apple Health / Google Fit export; community (phase 3); WCAG 2.2 AA; offline-first.

## 9. Tech stack

**Next.js 15 (App Router) + Fastify API + PostgreSQL (pg_trgm; pgvector deferred) + Redis + R2.** One language end to end; backend scales independently; one DB for relational, text search and embeddings.

| Layer | Pick |
| --- | --- |
| Front end | Next.js 15, React 19, TS, Tailwind + shadcn/ui, TanStack Query, Zustand |
| PWA | Serwist, Dexie (IndexedDB), Web Push, Web Share, getUserMedia |
| On-device ML | TF.js / MediaPipe Tasks, ONNX Runtime Web, ZXing-wasm |
| API | Fastify 5, REST under `/v1`; WebSocket gateway to come. Chosen over NestJS to reuse `fuelio-backend`'s tested infrastructure (zod-validated env, `buildApp()`/`.inject()` test harness, error taxonomy) rather than re-deriving it. |
| DB | PostgreSQL 16 + pg_trgm, Prisma. pgvector deferred to the LLM work: it needs the `pgvector/pgvector:pg16` image and nothing needs embeddings yet. |
| Cache/queues | Redis (Upstash or self-hosted) + BullMQ |
| Storage | Cloudflare R2 (no egress fees) |
| Auth | Auth.js — magic link + Google/Apple; guest mode first |
| LLM | behind `LLMProvider` interface; vendor swappable by config |
| Hosting | Vercel (web) + Fly.io/Railway (API + Postgres) → Hetzner + Docker later |
| Observability | Sentry, OpenTelemetry → Grafana Cloud, PostHog self-hosted |
| CI/CD | GitHub Actions, Vitest, Playwright, Lighthouse CI |

Why not Supabase/Firebase only: the solver, ingestion and LLM orchestration need real server code and background jobs. Supabase as Postgres host is fine.

Monorepo (Turborepo + pnpm): `apps/web`, `apps/api`, `packages/engine`, `packages/data`, `packages/ui`, `packages/db`, `packages/i18n`.

`packages/data` holds seed content with no I/O — regional recipe pools, region and currency definitions, and a per-100 g food table. It exists so `packages/engine` can stay pure math: the solver takes a pool as an argument and never reaches for data itself. Each part of it is retired as the real database and importers land.

## 10. Global food database

| Source | Coverage | Licence | Role |
| --- | --- | --- | --- |
| USDA FoodData Central | ~370k foods incl. 350k+ branded (US) | Public domain; API key 1,000 req/h | Gold-standard generics + micronutrients |
| Open Food Facts | 3M+ packaged products worldwide, barcode-keyed | ODbL | Barcodes anywhere; nightly Parquet import |
| National tables (FAO/INFOODS, UK CoFID, India IFCT, Pakistan FCT, Japan STFC, EuroFIR) | Local staples and dishes | Mostly open gov data | Regional dishes USDA lacks |
| TheMealDB + own corpus | Recipes | Free | Seed for the tier solver |
| User contributions | Local brands, home dishes, prices | CC BY-SA | Gap fill; moderated until 3 confirmations |

Schema: `foods(id, canonical_name, source, source_id, barcode, brand, country_codes[], category, is_recipe, verified, embedding vector(768))`, `food_nutrients(food_id, nutrient_id, amount_per_100g)`, `food_portions(food_id, label, grams)`, `food_names(food_id, lang, name)`, `food_prices(food_id, country, city?, price_per_kg_local, currency, source, observed_at)`, `recipes(...)`, `recipe_ingredients`.

Ingestion: nightly BullMQ job → normalise to per-100 g → dedupe by barcode then name + nutrient-vector similarity → embed → upsert. Search blends pg_trgm + full text + pgvector.

Photo food logging: compress to 512 px → vision LLM returns `[{food, grams_estimate, confidence}]` → map to canonical DB → editable portions. Perceptual-hash cache.

Books/articles: Markdown in `articles` with tags + embeddings for RAG. Public-domain or self-written only.

## 11. Architecture & data model

Browser does scanning (pose, BMI, barcode) and holds offline state; API owns the numbers, solver and LLM orchestration; one Postgres serves relational data, search and embeddings; workers import open datasets nightly. `packages/engine` is shared so the client computes targets offline and the server recomputes weekly.

Core tables: `users`, `profiles`, `scans`, `targets` (append-only), `plans` + `plan_meals`, `food_logs`, `weigh_ins`, `conversations` + `messages` (cards as typed JSON), `articles`.

Endpoints: `POST /v1/onboarding/step`, `POST /v1/targets/compute`, `POST /v1/plans/generate?tier=`, `POST /v1/plans/{id}/swap`, `POST /v1/logs` (+ `/photo`, `/barcode/{ean}`), `GET /v1/foods/search`, `WS /v1/chat`. Versioned, rate-limited per anonymous id, idempotency keys on writes.

## 12. Keeping it free

| Cost driver | Control | Target @100k MAU |
| --- | --- | --- |
| LLM chat | scripted onboarding; Haiku-class; cached profile; 1,500-token cap; semantic cache | ~$300–600/mo |
| Photo logging | 512 px; phash cache; 20/day cap then text/barcode | ~$200–400/mo |
| Body scan | on-device stages 1–2 | $0 |
| Hosting | Vercel + one Fly/Hetzner box; CDN-cached search | $50–150/mo |
| Storage | opt-in photos only; R2 | < $20/mo |
| Food data | open datasets | $0 |

**Is the AI free? No.** APIs bill per token. Keep it near zero by: (1) making the LLM optional — phase 1 has zero AI calls; (2) self-hosting an open model (Llama 3.x 8B / Qwen 2.5 7B, Qwen2-VL for photos) on one GPU VPS at a flat ~$60–150/mo; (3) free tiers (Gemini Flash, Groq, OpenRouter) during beta only.

Funding without breaking "free": donations / Open Collective, grants, supporter badge with no gating, labelled affiliate links on Premium shopping lists, later B2B API for gyms/clinics. No ads in the coach flow. Open-source the engine and ingestion (MIT/AGPL).

## 13. Roadmap

| Phase | When | Scope | Gate |
| --- | --- | --- | --- |
| 0 Foundation | Weeks 1–2 | Monorepo, CI, PWA shell, schema, auth, engine + tests, USDA/OFF import | engine tests green; 100k foods searchable |
| 1 MVP | Weeks 3–8 | Scripted chat onboarding, height/weight/goal/budget, 3-tier plans for 2 regions, 3 guides, text/barcode log | 50 beta users finish onboarding < 3 min |
| 2 Scan + AI | Weeks 9–14 | On-device pose scan, BMI estimate, LLM coach, photo logging, weekly adaptive targets | LLM cost < $0.01 per active user/day |
| 3 Grow | Weeks 15–24 | 5 languages, 10 regions, price crowd-sourcing, household + restaurant mode, community, open-source | public launch |

**Phase 1 done when:** a new user in Pakistan or the UK installs from the URL, finishes onboarding in < 3 min, gets three full-day plans in local currency, reads their guide, logs a meal by barcode — offline-capable after first load, Lighthouse PWA 100.

**First week:**
1. ~~`pnpm dlx create-turbo@latest`; add `apps/web`, `apps/api`, `packages/engine`, `packages/db`.~~ Done, web-first: `apps/web`, `packages/engine`, `packages/data`.
2. ~~`packages/engine`: BMR, TDEE, goal adjustment, macro split; 10 hand-computed test cases.~~ Done — plus safety rails, weekly adaptation, the tier solver and the guides, 60 tests.
3. Prisma schema: users, profiles, targets, foods, food_nutrients, food_portions; Docker Postgres + Redis.
4. Import script: USDA Foundation + SR Legacy; Open Food Facts Parquet for 2 countries.
5. ~~PWA shell: manifest, Serwist SW, install prompt, offline page~~ done; deploy Vercel + Fly.io still to do.
6. ~~Chat component: message list, chip row, three card types (slider, choice, plan).~~ Done — scripted state machine, transcript, chips/cards/slider/multi controls.

**Where the MVP stands.** The whole phase-1 journey runs client-side: onboarding → targets → three tiered plans for PK and GB → shopping list → guides → text logging → weigh-in, offline after first load. Since `packages/engine` is shared, adding `apps/api` moves the same calls server-side rather than rewriting them.

Still open before "Phase 1 done": the real food database (USDA + Open Food Facts), barcode logging, deployment and a Lighthouse CI run, then 50 beta users finishing onboarding in under 3 minutes.

## 14. Risks & compliance

| Risk | Mitigation |
| --- | --- |
| Health-advice liability | "Not medical advice", calorie floors, safety rails, no diagnosis language |
| Body-image harm | Ranges not numbers; health/strength framing; weight display opt-out; help lines on risk keywords |
| Photo privacy | On-device default; explicit opt-in; deletion within 24 h; no third-party trackers |
| GDPR / UK GDPR / Pakistan PDPB / India DPDP | Data minimisation, export + delete endpoints, consent log, EU residency option, DPAs |
| Open Food Facts ODbL | Publish merged food DB under ODbL; user data separate |
| LLM hallucination | LLM never invents numbers; cites engine + DB rows; red-team prompts in CI |
| Scan over-trust | Confidence range, confirm step, manual measuring guide |
| Abuse / cost spike | Per-user and per-IP quotas, Turnstile, anomaly alerts |
| iOS PWA limits | Early install prompt, graceful degradation, Capacitor wrapper later if needed |

**Open questions**
- [ ] Launch regions and languages for v1 (suggest: Pakistan, India, UK, US; English + Urdu + Hindi)
- [ ] Scan photo upload: strictly opt-in, or never uploaded in v1?
- [ ] Open-source the whole repo or only engine + ingestion?
- [ ] Funding path for the LLM bill past ~50k users

## Sources

- Cal AI acquisition and revenue: https://letsdatascience.com/news/cal-ai-sells-to-myfitnesspal-after-rapid-growth-f789c949
- 2026 app comparisons: https://fitia.app/learn/article/best-food-tracking-apps-2026/
- USDA FoodData Central API: https://fdc.nal.usda.gov/api-guide.html
- Open Food Facts docs: https://openfoodfacts.github.io/documentation
- Digital Scale (open-source BMI from photo): https://github.com/im-ethz/DigitalScale
- MediaPipe Pose Landmarker: https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
