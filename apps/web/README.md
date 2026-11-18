# NutriFree frontend

The Next.js PWA runs onboarding, nutrition calculations, meal planning and logging on the device. The browser stores the profile and activity locally. API sync is planned.

## App flow

1. At `/`, the scripted coach collects country, profile, activity, goal, food rules, health answers and an optional daily food budget.
2. The Today screen shows targets when the engine's safety checks allow them. Users can log food by text or from their planned meals.
3. At `/meals`, users switch among Economic, Medium and Premium and see daily and per-meal prices in the recipe pool's currency. Pakistan uses Rs and Great Britain uses £. Users can swap dishes or generate another day.
4. At `/learn`, users can open the gain, lose, shape and maintenance guides. At `/progress`, they can record weigh-ins. At `/me`, they can update profile answers and budget. `/scan` is a placeholder for the planned on-device scan.

## Run and test

From the repository root:

```bash
pnpm install
pnpm dev
pnpm --filter @nutrifree/web test
```

Open `http://localhost:3000`. To test installation and offline behavior, stop the dev server and run a production build. Serwist registers the service worker in production. Load the app once online before checking the offline flow. Run Lighthouse CI against the production app to check the project's PWA score target of 100.

```bash
pnpm --filter @nutrifree/web build
pnpm --filter @nutrifree/web start
```

## Deploy

In Vercel, connect `tayyab90m/nutrition-app`, set the root directory to `apps/web` and use `main` as the production branch. The current web app runs without backend credentials. In the project dashboard, confirm the production domain points to a ready deployment from `main`. Check that the site loads and the planner shows three prices for a completed profile.

See [architecture and project instructions](../../AGENTS.md).
