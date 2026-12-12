import { defineConfig } from "@playwright/test";

// The end-to-end tests start their own backend (8100) and frontend (5174) on a database of their own,
// data/test.db, and never attach to servers that are already running: they can't touch your data.
export const API = "http://127.0.0.1:8100";
export const WEB = "http://localhost:5174";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1, // one shared test database, reset before each test
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  // In CI, also write an HTML report (playwright-report/), which the workflow uploads when the run fails.
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }]]
    : [["list"]],
  outputDir: "test-results",
  use: {
    baseURL: WEB,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    locale: "en-US",
  },
  webServer: [
    {
      command: "npm run e2e:api",
      url: `${API}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ACCOUNTABLE_TEST: "1",
        ACCOUNTABLE_DB: "data/test.db",
        ACCOUNTABLE_PORT: "8100",
        ACCOUNTABLE_FRONTEND_PORT: "5174",
      },
    },
    {
      command: "npm run e2e:web",
      url: WEB,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { ACCOUNTABLE_API_PORT: "8100", ACCOUNTABLE_WEB_PORT: "5174" },
    },
  ],
});
