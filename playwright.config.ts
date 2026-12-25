import { defineConfig, devices } from "@playwright/test";

const PORT = 3300;
/** Set to test a site that is already running: `LIVE_URL=https://... npm run e2e -- --project=live`. */
const live = process.env.LIVE_URL;
/** Set to the address of a local Convex server to play on that instead of on browser storage. */
const convex = process.env.E2E_CONVEX_URL;

const ONLY_ELSEWHERE = ["live.spec.ts", "convex.spec.ts"];

if (convex && !/^http:\/\/(127\.0\.0\.1|localhost):/.test(convex)) throw new Error("E2E_CONVEX_URL must be a server on this machine.");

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
    : convex
    ? [{ name: "convex", testMatch: ["convex.spec.ts", "game.spec.ts", "kinds.spec.ts"], use: devices["Desktop Chrome"] }]
    : [
        { name: "chromium", testIgnore: ONLY_ELSEWHERE, use: devices["Desktop Chrome"] },
        { name: "firefox", testIgnore: ONLY_ELSEWHERE, use: devices["Desktop Firefox"] },
        // Playwright's WebKit for Linux crashes now and then on an emoji beside a running animation, so
        // here it tests the version for people who prefer less motion. The other two test the motion.
        { name: "webkit", testIgnore: ONLY_ELSEWHERE, use: { ...devices["Desktop Safari"], contextOptions: { reducedMotion: "reduce" } } },
      ],
  webServer: live
    ? undefined
    : {
        command: `npm run build && npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        // Never a Convex project in the cloud. An empty value means browser storage, and also wins from .env.local.
        env: { NEXT_PUBLIC_CONVEX_URL: convex ?? "" },
        timeout: 180_000,
      },
});
