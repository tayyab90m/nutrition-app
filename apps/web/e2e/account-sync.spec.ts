import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test.skip(!process.env.NUTRIFREE_TEST_SYNC, "Requires the local API and test database");

test("syncs progress and requires proof of email ownership on a new device", async ({ page, browser, baseURL }) => {
  const email = `sync-${crypto.randomUUID()}@nutrifree.test`;
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your name" }).fill("Sync Test");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Use your email to recover your meal plan and progress", { exact: false })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Save email", exact: true }).click();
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
  await page.goto("/progress");
  await page.getByRole("spinbutton", { name: "Today's weight (kg)" }).fill("78.2");
  await page.getByRole("button", { name: "Save today's weight" }).click();
  await expect.poll(async () => {
    const response = await page.request.get("/api/nutrifree/sync");
    const { state } = await response.json();
    return [state?.logs[0]?.plannedMeal?.snapshot?.recipe?.name, state?.weighIns[0]?.weightKg, state?.currentPlan?.meals?.length];
  }).toEqual([dish, 78.2, 4]);

  const second = await browser.newContext({ baseURL });
  try {
    const other = await second.newPage();
    await other.goto("/me");
    await other.getByLabel("Email", { exact: true }).fill(email);
    await other.getByRole("button", { name: "Save email", exact: true }).click();
    await expect(other.getByRole("alert").filter({ hasText: "This email is already in use" })).toContainText("This email is already in use");
    expect((await other.request.get("/api/nutrifree/sync")).status()).toBe(401);
    const mailDirectory = process.env.NUTRIFREE_TEST_MAIL_DIR;
    const restored = mailDirectory ? other : page;
    if (mailDirectory) {
      await other.goto("/");
      await other.getByRole("button", { name: "I already have a plan" }).click();
      await other.getByLabel("Saved plan email").fill(email);
      await other.getByRole("button", { name: "Load my plan" }).click();
      await expect(other.getByText("If a plan is linked to that email", { exact: false })).toBeVisible();

      let link = "";
      await expect.poll(async () => {
        link = await readFile(`${mailDirectory}/${email}.txt`, "utf8").catch(() => "");
        return link.length > 0;
      }).toBe(true);
      await other.goto(link);
      await other.getByRole("button", { name: "Open my dashboard" }).click();
      await expect(other.getByRole("heading", { name: /Sync Test/ })).toBeVisible();
      expect(await other.evaluate(() => [
        localStorage.getItem("nutrifree-v1"), localStorage.getItem("nutrifree-sync"),
      ])).toEqual([null, null]);
    } else {
      await page.evaluate(() => {
        localStorage.removeItem("nutrifree-v1");
        localStorage.removeItem("nutrifree-sync");
      });
      await page.goto("/");
      await expect(page.getByRole("heading", { name: /Sync Test/ })).toBeVisible();
    }
    await restored.goto("/meals");
    await expect(restored.locator("#breakfast").getByRole("heading", { level: 2 })).toHaveText(dish ?? "");
    await expect(restored.getByRole("button", { name: "Breakfast logged" })).toBeDisabled();
    await restored.goto("/progress");
    await expect(restored.getByRole("spinbutton", { name: "Today's weight (kg)" })).toHaveValue("78.2");
  } finally {
    await second.close();
  }
});
