import { defineConfig } from "@playwright/test";

const PORT = 3200;

/**
 * End-to-end tests run against a production build with its own empty data
 * directory (.e2e/data), so they never touch real data. They drive the
 * installed Google Chrome: no browser download is needed.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  // One worker, in file order: the specs share a database and build on each other.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: "chrome", trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: {
    command: `npm run build && npx next start -H 127.0.0.1 -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: { FORGEOPS_DATA_DIR: ".e2e/data" },
  },
});
