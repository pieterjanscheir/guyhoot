import { defineConfig, devices } from "@playwright/test";

const PORT = 3210;
/** Set to test a site that is already running: `LIVE_URL=https://... npm run e2e -- --project=live`. */
const live = process.env.LIVE_URL;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // A test that only passes the second time is broken too.
  failOnFlakyTests: !live && !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: live ?? `http://localhost:${PORT}`,
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
    screenshot: "only-on-failure",
    trace: "on-first-retry",
  },
  expect: { timeout: 10_000 },
  projects: live
    ? [{ name: "live", testMatch: "live.spec.ts", use: devices["Desktop Chrome"] }]
    : [
        { name: "chromium", testIgnore: "live.spec.ts", use: devices["Desktop Chrome"] },
        { name: "firefox", testIgnore: "live.spec.ts", use: devices["Desktop Firefox"] },
        { name: "webkit", testIgnore: "live.spec.ts", use: devices["Desktop Safari"] },
      ],
  webServer: live
    ? undefined
    : {
        command: `npm run build && npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        // Always browser storage, so tests never touch a Convex project. An empty value also wins from .env.local.
        env: { NEXT_PUBLIC_CONVEX_URL: "" },
        timeout: 180_000,
      },
});
