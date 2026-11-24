# NutriFree frontend

The Next.js PWA runs onboarding, nutrition calculations, meal planning and logging on the device. NutriFree requires an internet connection. Account data stays in the database, with an in-memory working copy for the active view. Email is required as the second onboarding question. It creates a database record and a browser session. Me shows the email read-only until the user selects Change email. Onboarding answers, planning preferences, grocery checklist, logged meal snapshots and weigh-ins sync to that record. The app fetches saved state on open or reload and checks for changes every 30 minutes while visible. Edits are uploaded as they happen. On a new browser, choose I already have a plan and enter the one-time code sent to the linked email. This opens the dashboard and creates a device session for future visits.

## App flow

1. At `/`, the scripted coach collects country, profile, activity, goal, food rules and health answers. Users can open **Scan your body** during onboarding, confirm their measurements and return to the coach.
2. The Today screen shows targets when the engine's safety checks allow them. Users can choose regional meals and servings from the dashboard, search for individual foods, log their planned meals, or reuse a past portion from Recently logged. Meal labels use the current plan, portion calories and food preferences. The nutrition estimates have tappable explanations, including the BMI formula and its limits.
3. At `/meals`, users switch among Economic, Medium and Premium and see daily and per-meal prices in the recipe pool's currency. Pakistan uses Rs, the United Kingdom uses £, Saudi Arabia uses SAR and Japan uses ¥. Other countries show the catalog used for their plan. Each day includes breakfast, lunch, dinner, a snack and an estimated fluid target. Users can swap dishes, generate another day or opt into daily meal rotation. The grocery checklist groups the selected plan’s estimated ingredients by aisle and remembers checked items on the current device.
4. At `/learn`, users can open the gain, lose, shape and maintenance guides. At `/progress`, they can record weigh-ins. At `/me`, they can update profile answers and budget or open `/scan`.
5. At `/scan`, users can open the live camera or choose a recent photo. The live camera shows framing guidance and captures automatically after five continuous seconds in position. MediaPipe draws the body outline and opens a form to confirm measured height and weight. For a completed profile, the engine applies its safety checks before showing BMI. Photos and outlines stay in memory and are cleared when the user leaves the screen. Only confirmed measurements are saved to the local profile.

The country menus draw on dietary guidance about food variety. Recipe nutrition and grocery prices are seed estimates and can vary by ingredients, brands and shops. [Pakistan dietary guidelines](https://pc.gov.pk/uploads/report/Pakistan_Dietary_Nutrition_2019.pdf), [Saudi Healthy Food Palm](https://www.moh.gov.sa/en/healthawareness/pages/saudihealthfoodguide.aspx), [Japan Food Guide](https://www.fao.org/nutrition/education/food-dietary-guidelines/regions/japan/en/)

The fluid card displays the engine’s estimated daily target. Juice recipes use unsweetened juice and cap the planned portion at 150 mL. [NHS guidance on hydration](https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/water-drinks-nutrition/)

## Run and test

From the repository root:

```bash
pnpm install
pnpm dev
pnpm --filter @nutrifree/web test
```

Open `http://localhost:3000`. The production service worker supports the installable web app and fetches content from the network. Use Lighthouse CI for performance, accessibility, best practices and SEO. Browser tests check the app manifest, the connection screen and recovery directly.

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

### Recovery browser test

After preparing the isolated API test database, create a temporary mailbox directory and export its path as `NUTRIFREE_TEST_MAILBOX` in both terminals. Start the API locally from `apps/api` with the test database and a fake Resend transport:

```bash
NODE_ENV=test HOST=127.0.0.1 RESEND_API_KEY=local-test RECOVERY_EMAIL_FROM=test@nutrifree.test \
  node --import tsx --import ./tests/setup.ts --import ./tests/recovery-mailbox.mjs src/server.ts
```

Build the web app with `NUTRIFREE_API_ORIGIN` pointing at that API. Run the browser test with `NUTRIFREE_TEST_SYNC=1`:

```bash
NUTRIFREE_API_ORIGIN=http://127.0.0.1:4000 pnpm --filter @nutrifree/web build
NUTRIFREE_TEST_SYNC=1 pnpm --filter @nutrifree/web exec playwright test e2e/account-sync.spec.ts --project desktop
```

The test saves a profile and progress, requests a recovery code in a new browser, reads the outgoing message from the temporary mailbox, and verifies the dashboard and weigh-in after reload. The test makes no external email requests.

## Deploy

In Vercel, connect `tayyab90m/nutrition-app`, set the root directory to `apps/web` and use `main` as the production branch. The current web app runs without backend credentials. In the project dashboard, confirm the production domain points to a ready deployment from `main`. Check that the site loads and the planner shows three prices for a completed profile.

The default public origin is `https://www.nutrifreecoach.online`. Set `NUTRIFREE_SITE_URL` to override it for a different canonical host. This origin drives the canonical links, social previews and `/sitemap.xml`. The sitemap lists the homepage and nutrition guides. Preview deployments and personal app screens ask search engines to skip indexing them. Keep the Google Search Console ownership file in `public/` and submit `sitemap.xml` for the verified property.

You can attach multiple custom domains to the same Vercel project. Use the primary origin for canonical links and the sitemap. For new aliases used only as entry points, configure a permanent redirect to the primary domain in Vercel. Browser sessions are scoped to their original host, so a user switching hosts may need to recover their plan by email.

See [architecture and project instructions](../../AGENTS.md).


The web build proxies `/api/nutrifree/*` to `NUTRIFREE_API_ORIGIN` with same-origin authentication cookies. Development defaults to the local API on port 4000. Configure a test API explicitly when testing a production build locally. Apply the account-state Prisma migration before enabling sync in production. Leave `COOKIE_DOMAIN` unset for the proxy.
