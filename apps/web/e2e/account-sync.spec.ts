import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Route } from "@playwright/test";

test.skip(!process.env.NUTRIFREE_TEST_SYNC, "Requires the local API and test database");
test.use({ serviceWorkers: "block" });

test("syncs progress and offers email recovery on a new browser", async ({ page, browser, baseURL, playwright }) => {
  const email = `sync-${crypto.randomUUID()}@nutrifree.test`;
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your name" }).fill("Sync Test");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Attach your email to back up your meal plan and progress", { exact: false })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(email);
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/nutrifree/auth/email", async (route) => {
    await waiting;
    await route.continue();
  }, { times: 1 });
  await page.getByRole("button", { name: "Save email", exact: true }).click();
  await expect(page.getByRole("status", { name: "Loading your NutriFree data" })).toBeVisible();
  release();
  await expect(page.getByText("Synced to your account.")).toBeVisible();

  const country = page.getByRole("combobox", { name: "Country" });
  await country.fill("Japan");
  await page.getByRole("option", { name: "Japan", exact: true }).click();
  await page.getByRole("button", { name: /Just eat healthier/ }).click();
  await page.getByRole("button", { name: "Male", exact: true }).click();
  for (const [label, value] of [["Age (years)", "30"], ["Height (cm)", "175"], ["Weight (kg)", "78"]] as const) {
    await page.getByLabel(label).fill(value);
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await page.getByRole("button", { name: "Moderate", exact: true }).click();
  await page.getByRole("button", { name: "No restrictions", exact: true }).click();
  await page.getByRole("button", { name: "None of these", exact: true }).click();
  await page.getByRole("link", { name: "See breakfast" }).click();
  const breakfast = page.locator("#breakfast");
  const dish = await breakfast.getByRole("heading", { level: 2 }).textContent();
  await breakfast.getByRole("button", { name: "Log breakfast" }).click();
  await page.getByRole("link", { name: "Progress", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Today's weight (kg)" }).fill("78.2");
  await page.getByRole("button", { name: "Save today's weight" }).click();
  await expect.poll(async () => {
    const response = await page.request.get("/api/nutrifree/sync");
    const { state } = await response.json();
    return [state?.logs[0]?.plannedMeal?.snapshot?.recipe?.name, state?.weighIns[0]?.weightKg, state?.currentPlan?.meals?.length];
  }).toEqual([dish, 78.2, 4]);

  await page.context().clearCookies({ name: "nf_at" });
  const lostResponse = await playwright.request.newContext({ baseURL });
  let renewalId: string | undefined;
  try {
    await page.route("**/api/nutrifree/auth/refresh", async (route) => {
      const original = route.request();
      renewalId = original.postDataJSON().renewalId;
      const response = await lostResponse.post(original.url(), {
        headers: await original.allHeaders(),
        data: original.postDataJSON(),
      });
      expect(response.ok()).toBe(true);
      await route.fulfill({ status: 503 });
    }, { times: 1 });
    await page.reload();
    await expect(page.getByRole("heading", { name: "NutriFree needs a connection" })).toBeVisible();
  } finally {
    await lostResponse.dispose();
  }

  const sibling = await page.context().newPage();
  let siblingRenewals = 0;
  await sibling.route("**/api/nutrifree/auth/refresh", (route) => {
    siblingRenewals += 1;
    expect(renewalId).toBeTruthy();
    expect(route.request().postDataJSON().renewalId).toBe(renewalId);
    return route.continue();
  });
  const renewed = sibling.waitForResponse((response) => response.url().endsWith("/api/nutrifree/auth/refresh"));
  await sibling.goto("/progress");
  expect((await renewed).ok()).toBe(true);
  await expect(sibling.getByRole("spinbutton", { name: "Today's weight (kg)" })).toHaveValue("78.2");
  expect(siblingRenewals).toBe(1);
  await sibling.unroute("**/api/nutrifree/auth/refresh");

  await page.context().clearCookies({ name: "nf_at" });
  const refreshRequests: string[] = [];
  const recordRenewal = (request: import("@playwright/test").Request) => {
    if (request.url().endsWith("/api/nutrifree/auth/refresh")) refreshRequests.push(request.url());
  };
  page.context().on("request", recordRenewal);
  try {
    await Promise.all([page.reload(), sibling.reload()]);
    await expect(page.getByRole("spinbutton", { name: "Today's weight (kg)" })).toHaveValue("78.2");
    await expect(sibling.getByRole("spinbutton", { name: "Today's weight (kg)" })).toHaveValue("78.2");
    expect(refreshRequests).toHaveLength(1);
  } finally {
    page.context().off("request", recordRenewal);
  }
  await sibling.close();

  const second = await browser.newContext({ baseURL });
  try {
    const other = await second.newPage();
    await other.goto("/me");
    await other.getByLabel("Email", { exact: true }).fill(email);
    await other.getByRole("button", { name: "Save email", exact: true }).click();
    await expect(other.getByRole("alert").filter({ hasText: "This email is already linked" })).toBeVisible();
    await other.goto("/");
    await other.getByRole("link", { name: "I already have a plan" }).click();
    await expect(other.getByLabel("Saved plan email")).toBeVisible();
    await expect(other.getByRole("button", { name: "Send code" })).toBeVisible();
    const mailbox = process.env.NUTRIFREE_TEST_MAILBOX;
    if (mailbox) {
      await other.getByLabel("Saved plan email").fill(email);
      await other.getByRole("button", { name: "Send code" }).click();
      await expect(other.getByLabel("Email code")).toBeVisible();
      const message = await readFile(join(mailbox, email), "utf8");
      const code = message.match(/^([A-Za-z0-9_-]{12})$/m)?.[1];
      expect(code).toBeDefined();
      await other.getByLabel("Email code").fill(code!);
      await other.getByRole("button", { name: "Open dashboard" }).click();
      await expect(other.getByRole("heading", { name: /Sync Test/ })).toBeVisible();
      await other.goto("/progress");
      await expect(other.getByRole("spinbutton", { name: "Today's weight (kg)" })).toHaveValue("78.2");
      await other.reload();
      await expect(other.getByRole("spinbutton", { name: "Today's weight (kg)" })).toHaveValue("78.2");

      await page.goto("/meals");
      await other.goto("/meals");
      await expect(other.getByRole("button", { name: "Breakfast logged" })).toBeDisabled();
      let releaseSave!: () => void;
      const holdSave = new Promise<void>((resolve) => { releaseSave = resolve; });
      let staleSave!: () => void;
      const staleSaveStarted = new Promise<void>((resolve) => { staleSave = resolve; });
      await other.route("**/api/nutrifree/sync", async (route) => {
        if (route.request().method() === "PUT") {
          staleSave();
          await holdSave;
        }
        await route.continue();
      });

      await other.getByRole("button", { name: "Log dinner" }).click();
      try {
        await staleSaveStarted;
        await page.getByRole("button", { name: "Log lunch" }).click();
        await expect.poll(async () => {
          const response = await page.request.get("/api/nutrifree/sync");
          const { state } = await response.json();
          return state?.logs.map((log: { plannedMeal?: { slot: string } }) => log.plannedMeal?.slot);
        }).toContain("lunch");
      } finally {
        releaseSave();
      }
      await expect(other.getByRole("button", { name: "Lunch logged" })).toBeDisabled();
      await expect(other.getByRole("button", { name: "Dinner logged" })).toBeDisabled();
      await expect.poll(async () => {
        const response = await page.request.get("/api/nutrifree/sync");
        return (await response.json()).state?.logs.some((log: { plannedMeal?: { slot: string } }) =>
          log.plannedMeal?.slot === "dinner");
      }).toBe(true);
      await page.reload();
      await expect(page.getByRole("button", { name: "Dinner logged" })).toBeDisabled();

      await other.goto("/");
      await page.goto("/me");
      await page.getByRole("button", { name: "Change name" }).click();
      const blockSession = (route: Route) => route.fulfill({ status: 401 });
      const blockWrite = (route: Route) => route.request().method() === "PUT" ? blockSession(route) : route.continue();
      await page.route("**/api/nutrifree/auth/me", blockSession);
      await page.route("**/api/nutrifree/auth/refresh", blockSession);
      await page.route("**/api/nutrifree/sync", blockWrite);
      await page.getByRole("textbox", { name: "Your name" }).fill("Updated Sync Test");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.getByRole("link", { name: "Reconnect saved plan" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Your answers" })).toHaveCount(0);
      await page.unroute("**/api/nutrifree/sync", blockWrite);
      await page.unroute("**/api/nutrifree/auth/me", blockSession);
      await page.unroute("**/api/nutrifree/auth/refresh", blockSession);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect.poll(async () => {
        const response = await page.request.get("/api/nutrifree/sync");
        return (await response.json()).state?.answers.name;
      }).toBe("Updated Sync Test");
      await other.reload();
      await expect(other.getByRole("heading", { name: /Updated Sync Test/ })).toBeVisible();
      await page.goto("/");
      const calorieRing = /kilocalories eaten/;
      const calories = await page.getByRole("img", { name: calorieRing }).getAttribute("aria-label");
      expect(calories).toMatch(calorieRing);
      await expect(other.getByRole("img", { name: calories! })).toBeVisible();
    }
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(["nutrifree-device-linked"]);
    const restored = page;
    await restored.goto("/");
    await expect(restored.getByRole("heading", { name: /Sync Test/ })).toBeVisible();
    await restored.goto("/me");
    await expect(restored.getByRole("heading", { name: "Linked email" })).toBeVisible();
    await expect(restored.getByLabel("Email", { exact: true })).toHaveValue(email);
    await expect(restored.getByLabel("Email", { exact: true })).toHaveAttribute("readonly", "");
    await expect(restored.getByText("Your meal plan and progress are synced to this email.")).toBeVisible();
    const newEmail = `updated-${email}`;
    await restored.getByRole("button", { name: "Change email", exact: true }).click();
    await restored.getByLabel("New email address").fill(newEmail);
    await restored.getByRole("button", { name: "Update email address" }).click();
    await expect(restored.getByLabel("Email", { exact: true })).toHaveValue(newEmail);
    await restored.reload();
    await expect(restored.getByLabel("Email", { exact: true })).toHaveValue(newEmail);
    await restored.goto("/meals");
    await expect(restored.locator("#breakfast").getByRole("heading", { level: 2 })).toHaveText(dish ?? "");
    await expect(restored.getByRole("button", { name: "Breakfast logged" })).toBeDisabled();
    await restored.goto("/progress");
    await expect(restored.getByRole("spinbutton", { name: "Today's weight (kg)" })).toHaveValue("78.2");
  } finally {
    await second.close();
  }
});
