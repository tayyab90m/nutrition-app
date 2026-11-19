import { expect, test } from "@playwright/test";

const samplePhoto = process.env.NUTRIFREE_SCAN_TEST_IMAGE;
if (samplePhoto) {
  test("scans a public test photo, calculates a calibrated range and confirms measurements", async ({ page }) => {
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.postData()) writes.push(request.url());
    });

    await page.goto("/scan");
    await page.locator('input[type="file"]').setInputFiles(samplePhoto);
    await page.getByRole("button", { name: "Scan body outline" }).click();
    await expect(page.getByRole("heading", { name: "Your scan report" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByLabel("Weight (kg)")).toHaveValue("");
    await page.getByText("Estimate height from this photo", { exact: true }).click();

    await page.getByLabel("Reference length (cm)").fill("100");
    await page.getByRole("slider", { name: "Adjust top marker" }).fill("20");
    await page.getByRole("slider", { name: "Adjust bottom marker" }).fill("70");
    await page.getByRole("checkbox", { name: /I measured this reference/ }).check();
    await expect(page.getByText(/Rough height estimate: \d+–\d+ cm/)).toBeVisible();
    await page.getByRole("button", { name: "Use estimate in height field" }).click();
    await expect(page.getByLabel("Height (cm)")).not.toHaveValue("");
    await expect(page.getByLabel("Weight (kg)")).toHaveValue("");
    await page.getByLabel("Weight (kg)").fill("78.2");
    await page.getByRole("button", { name: "Confirm and save" }).click();
    await expect(page.getByText("Measurements saved on this device")).toBeVisible();

    await page.getByRole("button", { name: "Remove photo" }).click();
    await expect(page.getByRole("img", { name: "Your full-body photo preview" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("img", { name: "Your full-body photo preview" })).toHaveCount(0);
    expect(writes).toEqual([]);
  });
}

if (process.env.NUTRIFREE_SCAN_TEST_VIDEO) {
  test("captures a framed full body after the countdown", async ({ page, context }) => {
    await context.grantPermissions(["camera"]);
    await page.goto("/scan");
    await page.getByRole("button", { name: "Take photo" }).click();
    await expect(page.getByText(/Hold still.*seconds left/)).toBeVisible({ timeout: 35_000 });
    await expect(page.getByRole("heading", { name: "Your scan report" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByLabel("Live camera preview")).toHaveCount(0);
    await expect(page.getByRole("img", { name: "Your full-body photo preview" })).toBeVisible();
  });
}
