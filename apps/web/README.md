# NutriFree frontend

The Next.js PWA runs onboarding, nutrition calculations, meal planning and logging on the device. The browser stores the profile and activity locally. API sync is planned.

## App flow

1. At `/`, the scripted coach collects country, profile, activity, goal, food rules and health answers. Users can open **Scan your body** during onboarding, confirm their measurements and return to the coach.
2. The Today screen shows targets when the engine's safety checks allow them. Users can log food by text or from their planned meals.
3. At `/meals`, users switch among Economic, Medium and Premium and see daily and per-meal prices in the recipe pool's currency. Pakistan uses Rs and Great Britain uses £. Users can swap dishes or generate another day.
4. At `/learn`, users can open the gain, lose, shape and maintenance guides. At `/progress`, they can record weigh-ins. At `/me`, they can update profile answers and budget or open `/scan`.
5. At `/scan`, users can open the live camera or choose a recent photo. The live camera shows framing guidance and captures automatically after five continuous seconds in position. MediaPipe draws the body outline and opens a form to confirm measured height and weight. For a completed profile, the engine applies its safety checks before showing BMI. Photos and outlines stay in memory and are cleared when the user leaves the screen. Only confirmed measurements are saved to the local profile.

## Run and test

From the repository root:

```bash
pnpm install
pnpm dev
pnpm --filter @nutrifree/web test
```

Open `http://localhost:3000`. To test offline behavior, stop the dev server and run a production build. Serwist registers the service worker in production and caches the core pages after one online visit. Use Lighthouse CI for performance, accessibility, best practices and SEO. The browser tests check the app manifest and offline navigation directly.

```bash
pnpm --filter @nutrifree/web build
pnpm --filter @nutrifree/web start
```

Run the desktop and narrow-mobile browser tests against a production build:

```bash
pnpm --filter @nutrifree/web exec playwright install chromium
pnpm --filter @nutrifree/web build
pnpm --filter @nutrifree/web test:e2e
```

Playwright starts its own local server. Set `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome` to use an installed Chrome. To include real MediaPipe inference in the tests, set `NUTRIFREE_SCAN_TEST_IMAGE` to a full-body test photo, or `NUTRIFREE_SCAN_TEST_VIDEO` to a Y4M camera fixture with a centered full-body subject. The fixtures stay outside the repo and the tests never access the machine's real camera.

## Deploy

In Vercel, connect `tayyab90m/nutrition-app`, set the root directory to `apps/web` and use `main` as the production branch. The current web app runs without backend credentials. In the project dashboard, confirm the production domain points to a ready deployment from `main`. Check that the site loads and the planner shows three prices for a completed profile.

Set `NUTRIFREE_SITE_URL` to the preferred public origin if it differs from Vercel's production URL. This origin drives the canonical links, social previews and `/sitemap.xml`. The sitemap lists the homepage and nutrition guides. Preview deployments and personal app screens ask search engines to skip indexing them.

See [architecture and project instructions](../../AGENTS.md).
