import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT ?? 3030);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 2,
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined,
    timezoneId: "UTC",
    locale: "en-GB",
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        ...(process.env.NUTRIFREE_SCAN_TEST_VIDEO
          ? [`--use-file-for-fake-video-capture=${process.env.NUTRIFREE_SCAN_TEST_VIDEO}`]
          : []),
      ],
    },
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 320, height: 740 } } },
  ],
  webServer: {
    command: `pnpm exec next start -H 127.0.0.1 -p ${port}`,
    url: baseURL,
    timeout: 30_000,
  },
});
