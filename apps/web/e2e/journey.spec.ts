import { expect, test, type Page } from "@playwright/test";

function navigation(page: Page) {
  return page.getByRole("navigation", { name: "Main navigation" }).filter({ visible: true });
}

test("opens public guides from navigation and the budget guide leads into the planner", async ({ page }) => {
  await page.goto("/");
  const guideDocument = page.waitForRequest((request) =>
    request.isNavigationRequest() && new URL(request.url()).pathname === "/learn");
  await navigation(page).getByRole("link", { name: "Guides" }).click();
  await guideDocument;
  await expect(page).toHaveURL(/\/learn$/);
  await expect(page.getByRole("heading", { name: "Nutrition guides" })).toBeVisible();
  await page.getByRole("link", { name: /How to plan meals on a grocery budget/ }).click();
  await expect(page).toHaveURL(/\/learn\/grocery-budget$/);
  await expect(page.getByRole("heading", { name: "How to plan meals on a grocery budget" })).toBeVisible();
  await page.getByRole("link", { name: "Open the free meal planner" }).click();
  await expect(page).toHaveURL(/\/$/);
});

async function fitsViewport(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const { clientWidth, scrollWidth } = document.documentElement;
    if (scrollWidth - clientWidth <= 1) return [];
    return [...document.querySelectorAll("body *")]
      .filter((element) => element.getBoundingClientRect().right > clientWidth + 1)
      .slice(0, 8)
      .map((element) => `${element.tagName}: ${element.getAttribute("class") ?? element.textContent?.trim().slice(0, 60)}`);
  })).toEqual([]);
  await expect(page.locator("a button")).toHaveCount(0);
}

test("starts from scan measurements and completes the daily nutrition flow", async ({ page }, testInfo) => {
  test.skip(!process.env.NUTRIFREE_TEST_SYNC, "Requires the local API and test database");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const country = testInfo.project.name === "mobile" ? "Japan" : "Saudi Arabia";
  const currency = country === "Japan" ? /¥/ : /SAR/;
  const name = testInfo.project.name === "mobile" ? "LongSyntheticNameForNarrowScreenTesting" : "QA Guest";

  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Your name" })).toBeVisible();
  await fitsViewport(page);
  await page.getByRole("link", { name: "Scan your body" }).click();
  await page.getByRole("button", { name: "Enter my measurements manually" }).click();
  await expect(page.getByLabel("Height (cm)")).toHaveValue("");
  await page.getByLabel("Height (cm)").fill("173.5");
  await page.getByLabel("Weight (kg)").fill("78.2");
  await page.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByText("Measurements saved on this device")).toBeVisible();
  await fitsViewport(page);
  await page.getByRole("link", { name: "Continue setup in Coach" }).click();

  await page.getByRole("textbox", { name: "Your name" }).fill(name);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText(/^Question 2 of /)).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Skip for now", exact: true })).toHaveCount(0);
  await page.getByLabel("Email", { exact: true }).fill(`journey-${crypto.randomUUID()}@nutrifree.test`);
  await page.getByRole("button", { name: "Save email", exact: true }).click();
  const countries = page.getByRole("combobox", { name: "Country" });
  await countries.fill(country);
  await countries.press("ArrowDown");
  await expect(page.getByRole("option", { name: country })).toHaveAttribute("aria-selected", "true");
  await countries.press("Enter");
  await page.getByRole("button", { name: /Just eat healthier/ }).click();
  await page.getByRole("button", { name: "Male", exact: true }).click();
  await expect(page.getByLabel("Age (years)")).toHaveValue("");
  await page.getByLabel("Age (years)").fill("30");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("button", { name: "Moderate", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Moderate", exact: true }).click();
  await page.getByRole("button", { name: "No restrictions", exact: true }).click();
  await page.getByRole("button", { name: "None of these", exact: true }).click();
  await expect(page.getByRole("heading", { name: new RegExp(name) })).toBeVisible();
  await fitsViewport(page);

  await page.emulateMedia({ reducedMotion: "reduce" });
  const dashboard = page.getByRole("heading", { name: new RegExp(name) }).locator("..");
  await expect(dashboard).toHaveCSS("animation-name", "none");
  await expect(page.getByRole("heading", { name: "Nutrition today" })).toBeVisible();
  const targets = page.getByRole("region", { name: "Your nutrition targets" });
  await expect(targets.getByRole("group", { name: "Daily macro targets" })).toBeVisible();
  await expect(targets.getByRole("group", { name: "Nutrition estimates" })).toBeVisible();
  const heroBox = await dashboard.boundingBox();
  const targetsBox = await targets.boundingBox();
  expect(heroBox).not.toBeNull();
  expect(targetsBox).not.toBeNull();
  expect(Math.abs((heroBox?.width ?? 0) - (targetsBox?.width ?? 0))).toBeLessThanOrEqual(1);
  await expect(page.getByLabel("Email", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Today's meals" })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "no-preference" });

  await page.getByRole("link", { name: "See breakfast" }).click();
  await expect(page).toHaveURL(/\/meals#breakfast$/);
  await expect(navigation(page).getByRole("link", { name: "Meals" })).toHaveAttribute("aria-current", "page");
  const tiers = page.getByRole("group", { name: "Price tier" });
  for (const name of ["Economic", "Medium", "Premium"]) {
    const choice = tiers.getByRole("button", { name: new RegExp(name) });
    await expect(choice).toContainText(currency);
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expect(tiers.locator("button[aria-pressed=true]")).toHaveCount(1);
    await expect.poll(() => tiers.evaluate((element) => {
      const selected = element.querySelector('button[aria-pressed="true"]')!.getBoundingClientRect();
      const indicator = element.querySelector('[aria-hidden="true"] span')!.getBoundingClientRect();
      return Math.max(Math.abs(selected.left - indicator.left), Math.abs(selected.right - indicator.right));
    })).toBeLessThanOrEqual(1);
  }
  await expect(page.getByText(`Menu for ${country} · Estimated grocery costs`)).toBeVisible();
  await expect(page.locator("#snack")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Water for the day" })).toBeVisible();
  const breakfast = page.locator("#breakfast");
  const recipe = breakfast.getByRole("heading", { level: 2 });
  const before = await recipe.textContent();
  await breakfast.getByRole("button", { name: "How to make it" }).click();
  await expect(breakfast.getByRole("button", { name: "Hide recipe" })).toHaveAttribute("aria-expanded", "true");
  await breakfast.getByRole("button", { name: "Swap", exact: true }).click();
  await expect(recipe).not.toHaveText(before ?? "");
  await breakfast.getByRole("button", { name: "Log breakfast" }).click();
  await expect(breakfast.getByRole("button", { name: "Breakfast logged" })).toBeDisabled();
  await expect(breakfast.getByRole("button", { name: "Swap", exact: true })).toBeDisabled();
  await expect(page.locator("#lunch").getByRole("button", { name: "Swap", exact: true })).toBeEnabled();
  const loggedName = await recipe.textContent();
  await page.getByRole("button", { name: "Give me a different day" }).click();
  await expect(recipe).toHaveText(loggedName ?? "");
  await expect.poll(async () => {
    const response = await page.request.get("/api/nutrifree/sync");
    return (await response.json()).state?.logs.some((log: { plannedMeal?: { slot: string } }) =>
      log.plannedMeal?.slot === "breakfast");
  }).toBe(true);
  const elapsed = await page.evaluate(() => Date.now());
  const nextDay = new Date(elapsed);
  nextDay.setDate(nextDay.getDate() + 1);
  await page.clock.setSystemTime(nextDay);
  await page.reload();
  await expect(breakfast.getByRole("button", { name: "Swap", exact: true })).toBeEnabled();
  await page.clock.setSystemTime(elapsed);

  await page.reload();
  await expect(tiers.getByRole("button", { name: /Premium/ })).toHaveAttribute("aria-pressed", "true");
  await expect(breakfast.getByRole("button", { name: "Breakfast logged" })).toBeDisabled();
  await fitsViewport(page);

  await page.getByRole("link", { name: "Set a daily food budget" }).click();
  await expect(page).toHaveURL(/\/me#food-budget$/);
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  const budget = page.locator("#food-budget");
  await budget.getByRole("button", { name: "Change daily food budget" }).click();
  await budget.getByRole("button", { name: "Save", exact: true }).click();
  await expect(budget).toContainText(currency);
  await fitsViewport(page);

  await expect(page.getByText("Your meal plan and progress are synced to this email.")).toBeVisible();
  const saved = await (await page.request.get("/api/nutrifree/sync")).json();
  await page.evaluate(({ state, userId, revision }) => {
    localStorage.setItem("nutrifree-sync", JSON.stringify({ userId, revision, pending: true }));
    localStorage.setItem("nutrifree-v1", JSON.stringify({
      version: 1, state: { ...state, answers: { ...state.answers, budget: 600 } },
    }));
  }, saved);
  await page.reload();
  await expect(budget.getByRole("button", { name: "Change daily food budget" })).toBeVisible();
  await expect(page.getByText("Your meal plan and progress are synced to this email.")).toBeVisible();
  expect(await page.evaluate(() => [
    localStorage.getItem("nutrifree-v1"), localStorage.getItem("nutrifree-sync"),
  ])).toEqual([null, null]);
  expect((await (await page.request.get("/api/nutrifree/sync")).json()).state.answers.budget).toBeNull();

  await navigation(page).getByRole("link", { name: "Coach" }).click();
  await expect(page.getByRole("heading", { name: "Logged today" })).toBeVisible();
  await expect(page.getByText("Planned meal", { exact: false })).toBeVisible();
  await page.getByText("Log an individual food", { exact: true }).click();
  await page.getByRole("searchbox", { name: "Search foods" }).fill("Banana");
  await page.getByRole("button", { name: /^Banana\b/ }).click();
  await page.getByLabel("Amount").fill("");
  await expect(page.getByRole("button", { name: "Add to today" })).toBeDisabled();
  await page.getByLabel("Amount").fill("135.5");
  await page.getByRole("button", { name: "Add to today" }).click();
  await expect(page.getByText("135.5 g", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Remove Banana" }).click();
  await expect(page.getByText("135.5 g", { exact: false })).toHaveCount(0);
  await page.getByRole("button", { name: "Why these numbers?" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await fitsViewport(page);

  await navigation(page).getByRole("link", { name: "Progress" }).click();
  const weight = page.getByRole("spinbutton", { name: "Today's weight (kg)" });
  await expect(weight).toHaveValue("");
  await expect(page.getByRole("button", { name: "Save today's weight" })).toBeDisabled();
  await page.clock.setSystemTime(new Date("2026-11-12T12:00:00Z"));
  await weight.fill("78.4");
  await page.getByRole("button", { name: "Save today's weight" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved today's weight.");
  await expect.poll(async () => {
    const response = await page.request.get("/api/nutrifree/sync");
    return (await response.json()).state?.weighIns[0]?.weightKg;
  }).toBe(78.4);
  await page.clock.setSystemTime(new Date("2026-11-19T12:00:00Z"));
  await page.reload();
  await weight.fill("78");
  await page.getByRole("button", { name: "Save today's weight" }).click();
  await expect(page.getByText("-0.40 kg this week")).toBeVisible();
  await weight.fill("77.9");
  await page.getByRole("button", { name: "Update today's weight" }).click();
  await expect(page.locator("time")).toHaveCount(2);
  await expect(page.getByText("-0.50 kg this week")).toBeVisible();
  await fitsViewport(page);

  await navigation(page).getByRole("link", { name: "Guides" }).click();
  await page.getByRole("link", { name: /How to gain weight gradually/ }).click();
  await expect(navigation(page).getByRole("link", { name: "Guides" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: /All guides/ }).click();
  await expect(page.getByRole("heading", { name: "Nutrition guides" })).toBeVisible();
  await fitsViewport(page);
  if (testInfo.project.name === "desktop") {
    for (const width of [768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      for (const name of ["Coach", "Meals", "Progress", "Me", "Guides"]) {
        await navigation(page).getByRole("link", { name, exact: true }).click();
        await expect(navigation(page).getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
        await fitsViewport(page);
      }
    }
  }
  expect(errors).toEqual([]);
});

test("switches and releases the camera and supports continuing without it", async ({ page, context }) => {
  await context.grantPermissions(["camera"]);
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const openCamera = devices.getUserMedia.bind(devices);
    devices.getUserMedia = (constraints) => {
      const video = constraints?.video;
      if (typeof video === "object") {
        document.documentElement.dataset.cameraFacing = JSON.stringify(video.facingMode);
      }
      // Chromium provides one fake camera for both requests.
      return openCamera({ ...constraints, video: true });
    };
  });
  await page.goto("/scan");
  await page.getByRole("button", { name: "Take photo" }).click();
  const video = page.getByLabel("Live camera preview");
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);
  const track = await video.evaluateHandle((element) => ((element as HTMLVideoElement).srcObject as MediaStream).getVideoTracks()[0]);
  await page.getByRole("button", { name: "Switch to front camera" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-camera-facing", '{"exact":"user"}');
  expect(await track.evaluate((value) => value?.readyState)).toBe("ended");
  await track.dispose();
  await expect.poll(() => video.evaluate((element) =>
    ((element as HTMLVideoElement).srcObject as MediaStream | null)?.getVideoTracks()[0]?.readyState
  )).toBe("live");
  const frontTrack = await video.evaluateHandle((element) => ((element as HTMLVideoElement).srcObject as MediaStream).getVideoTracks()[0]);
  await page.getByRole("button", { name: "Switch to rear camera" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-camera-facing", '{"ideal":"environment"}');
  expect(await frontTrack.evaluate((value) => value?.readyState)).toBe("ended");
  await frontTrack.dispose();
  await expect.poll(() => video.evaluate((element) =>
    ((element as HTMLVideoElement).srcObject as MediaStream | null)?.getVideoTracks()[0]?.readyState
  )).toBe("live");
  const rearTrack = await video.evaluateHandle((element) => ((element as HTMLVideoElement).srcObject as MediaStream).getVideoTracks()[0]);
  await page.getByRole("button", { name: "Close camera" }).click();
  await expect(video).toHaveCount(0);
  expect(await rearTrack.evaluate((value) => value?.readyState)).toBe("ended");
  await rearTrack.dispose();
  await page.getByRole("button", { name: "Enter my measurements manually" }).click();
  await expect(page.getByLabel("Height (cm)")).toBeVisible();
  await fitsViewport(page);
});

test("requires internet to open the installable coach", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Free meal planner and nutrition coach" })).toBeVisible();
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute("content", "yes");
  const response = await page.request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({ id: "/", start_url: "/", scope: "/", display: "standalone" });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await expect(page.getByRole("heading", { name: "NutriFree needs a connection" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Free meal planner and nutrition coach" })).toHaveCount(0);
  await expect(page.reload()).rejects.toThrow();
  await context.setOffline(false);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Free meal planner and nutrition coach" })).toBeVisible();
});

test("shows Apple install help in the browser and hides it after standalone launch", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { value: "iPhone" });
    Object.defineProperty(navigator, "standalone", { value: location.search === "?standalone" });
  });
  await page.goto("/learn");
  await page.getByRole("button", { name: "How to install" }).click();
  await expect(page.getByText(/Turn on Open as Web App/)).toBeVisible();
  await page.getByRole("button", { name: "Not now" }).click();
  await page.reload();
  await page.getByRole("button", { name: "How to install" }).click();
  await expect(page.getByText(/Turn on Open as Web App/)).toBeVisible();

  await page.goto("/learn?standalone");
  await expect(page.getByRole("heading", { name: "Nutrition guides" })).toBeVisible();
  await expect(page.getByRole("button", { name: "How to install" })).toHaveCount(0);
});

test("shows Android install help without a native prompt", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { value: "Android" });
    sessionStorage.setItem("nutrifree-install-dismissed", "1");
  });
  await page.goto("/learn");
  await page.getByRole("button", { name: "How to install" }).click();
  await expect(page.getByText(/Install and create shortcut/)).toBeVisible();

  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: "accepted" }),
    });
    window.dispatchEvent(event);
  });
  await page.getByRole("button", { name: "Install NutriFree" }).click();
  await expect(page.getByRole("button", { name: /install/i })).toHaveCount(0);
});



test.describe("dashboard sync", () => {
  test.use({ serviceWorkers: "block" });

  test("requires reconnection instead of displaying cached account data", async ({ page }) => {
    const user = { id: "cached-user", kind: "guest", email: "linked@nutrifree.test" };
    let network: "down" | "expired" | "recoverable" = "down";
    let csrfRequests = 0;
    await page.clock.install();
    await page.addInitScript((userId) => {
      localStorage.setItem("nutrifree-sync", JSON.stringify({ userId, revision: 1, pending: false }));
    }, user.id);
    await page.route("**/api/nutrifree/auth/me", (route) => route.fulfill({
      status: network === "down" ? 503 : 401,
    }));
    await page.route("**/api/nutrifree/auth/csrf", (route) =>
      route.fulfill({ json: { csrfToken: `token-${++csrfRequests}` } }));
    await page.route("**/api/nutrifree/auth/refresh", (route) => {
      if (network !== "recoverable") return route.fulfill({ status: 401 });
      expect(route.request().headers()["x-csrf-token"]).toBe(`token-${csrfRequests}`);
      if (csrfRequests === 3) {
        return route.fulfill({ status: 403, json: { error: { message: "Invalid csrf token" } } });
      }
      return route.fulfill({ json: { user } });
    });
    await page.route("**/api/nutrifree/sync", (route) => route.fulfill({
      json: {
        userId: user.id, revision: 1,
        state: {
          answers: {}, region: "PK", seed: "cached-seed", dayNonce: 0, tier: "medium",
          excludedRecipeIds: [], recentBySlot: {}, logs: [], weighIns: [],
        },
      },
    }));

    await page.goto("/me");
    await expect(page.getByRole("heading", { name: "NutriFree needs a connection" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your answers" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save email" })).toHaveCount(0);

    network = "expired";
    await page.clock.fastForward(10_100);
    await expect(page.getByRole("link", { name: "Reconnect saved plan" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save email" })).toHaveCount(0);
    await page.goto("/");
    const syncNotice = page.getByRole("region", { name: "Account sync" });
    await expect(syncNotice.getByRole("link", { name: "Reconnect saved plan" })).toHaveAttribute("href", "/recover");

    network = "recoverable";
    await page.goto("/me");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByLabel("Email", { exact: true })).toHaveValue(user.email);
    await expect(page.getByText("Your meal plan and progress are synced to this email.")).toBeVisible();
    expect(csrfRequests).toBe(4);

    const scan = page.getByRole("link", { name: "Open body scan" });
    await expect(scan).toHaveCSS("border-top-width", "2px");
    await expect(scan).toHaveCSS("border-top-color", "rgb(100, 125, 118)");
    await scan.focus();
    await expect(scan).toHaveCSS("outline-width", "2px");
    await scan.click();
    await expect(page).toHaveURL(/\/scan$/);
  });

  test("loads the saved dashboard, logs portions, explains BMI, and rotates the checked menu", async ({ page }) => {
    const user = { id: "guest", kind: "guest", email: "rotation@nutrifree.test" };
    let state = {
      answers: {
        name: "Rotation Test", region: "PK", goal: "maintain", sex: "male", age: 30,
        height: 172, weight: 78, activity: "moderate", dietary: [], health: [],
      },
      region: "PK", seed: "web-tiers", dayNonce: 0, tier: "medium",
      excludedRecipeIds: [], recentBySlot: {}, weighIns: [],
      logs: [{
        id: "past-lentils", date: "2026-11-22", label: "Lentils from yesterday", grams: 150,
        kcal: 180, proteinG: 12, fatG: 2, carbsG: 28, source: "plan",
        plannedMeal: { slot: "lunch", recipeId: "pk-daal-chawal" },
      }],
    };
    let revision = 1;
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    const syncStarted = page.waitForRequest((request) => request.method() === "GET" &&
      request.url().endsWith("/api/nutrifree/sync"));

    await page.clock.install({ time: new Date("2026-11-23T12:00:00Z") });
    await page.route("**/api/nutrifree/auth/me", (route) => route.fulfill({ json: { user, csrfToken: "test-token" } }));
    await page.route("**/api/nutrifree/sync", async (route) => {
      if (route.request().method() === "GET") {
        await waiting;
        await route.fulfill({ json: { userId: user.id, revision, state } });
        return;
      }
      const save = route.request().postDataJSON() as { state: typeof state };
      state = save.state;
      revision += 1;
      await route.fulfill({ json: { revision } });
    });
    await page.goto("/");
    await syncStarted;
    const spinner = page.getByRole("status", { name: "Loading your NutriFree data" });
    await expect(spinner).toBeVisible();
    await expect(page.getByRole("heading", { name: /Rotation Test/ })).toHaveCount(0);
    release();
    await expect(page.getByRole("heading", { name: /Rotation Test/ })).toBeVisible();
    await expect(spinner).toHaveCount(0);

    state.logs = [...state.logs, {
      ...state.logs[0]!, id: "other-device-lunch", date: "2026-11-23", label: "Lunch from another device",
    }];
    revision += 1;
    const remoteLunch = page.getByRole("button", { name: "Remove Lunch from another device" });
    await expect(remoteLunch).toHaveCount(0);
    await page.clock.fastForward(60_000);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(remoteLunch).toHaveCount(0);
    await page.clock.fastForward(29 * 60 * 1000);
    await expect(remoteLunch).toBeVisible();

    await page.getByText("Recently logged", { exact: true }).click();
    await page.getByRole("button", { name: "Log Lentils from yesterday again" }).click();
    await expect(page.getByRole("button", { name: "Remove Lentils from yesterday" })).toBeVisible();
    await expect(page.getByText("150 g · 180 kcal · 12 g protein", { exact: true })).toBeVisible();

    const launcher = page.getByRole("button", { name: "Show all meals" });
    await launcher.click();
    const picker = page.getByRole("dialog", { name: "Choose a meal" });
    await expect(picker).toBeVisible();
    const catalog = picker.getByRole("list", { name: "Meal catalog" });
    const recommended = catalog.getByRole("listitem").filter({ hasText: "Recommended for you" }).first();
    const addMeal = recommended.getByRole("button", { name: /^Add / });
    await expect(addMeal).toHaveCSS("border-top-width", "2px");
    const mealName = (await addMeal.getAttribute("aria-label"))!.slice(4);
    await addMeal.click();
    await recommended.getByRole("spinbutton", { name: "Servings" }).fill("0.5");
    await recommended.getByRole("button", { name: "Add to today" }).click();
    await expect(picker.getByRole("status")).toHaveText(`Added ${mealName} to today.`);
    await addMeal.click();
    await recommended.getByRole("button", { name: "Add to today" }).click();
    await expect(picker).toBeVisible();
    await fitsViewport(page);
    await page.keyboard.press("Escape");
    await expect(picker).not.toBeVisible();
    await expect(launcher).toBeFocused();
    await expect(page.getByRole("button", { name: `Remove ${mealName}`, exact: true })).toHaveCount(2);

    await page.getByText("BMI", { exact: true }).click();
    const explanation = page.getByRole("dialog");
    await expect(explanation.getByRole("heading", { name: "What is BMI?" })).toBeVisible();
    await expect(explanation.getByRole("link", { name: "About BMI · CDC" })).toBeVisible();
    await explanation.getByRole("button", { name: "Got it" }).click();


    await navigation(page).getByRole("link", { name: "Meals" }).click();
    const groceries = page.locator("details").filter({ hasText: "Grocery checklist" });
    await groceries.locator("summary").click();
    const ingredient = groceries.getByRole("checkbox").first();
    const checklistSaved = page.waitForResponse((response) => response.url().endsWith("/api/nutrifree/sync") &&
      response.request().method() === "PUT" && response.ok());
    await ingredient.check();
    await expect(ingredient).toBeChecked();
    await checklistSaved;
    await page.reload();
    await groceries.locator("summary").click();
    await expect(ingredient).toBeChecked();
    const rotation = page.getByRole("checkbox", { name: /Different meals each day/ });
    await expect(rotation).not.toBeChecked();
    const breakfast = page.locator("#breakfast").getByRole("heading", { level: 2 });
    const firstDish = await breakfast.innerText();
    const syncSave = page.waitForRequest((request) => request.method() === "PUT" &&
      request.url().endsWith("/api/nutrifree/sync") && request.postDataJSON().state.mealRotation?.date === "2026-11-23");
    await rotation.check();
    await expect(breakfast).toHaveText(firstDish);
    expect((await syncSave).postDataJSON().state.rotateMealsDaily).toBe(true);

    await page.clock.setFixedTime(new Date("2026-11-24T12:00:00Z"));
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(breakfast).not.toHaveText(firstDish);
    await expect(rotation).toBeChecked();
    await expect(ingredient).not.toBeChecked();
  });
});
