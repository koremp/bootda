import { defineConfig, devices } from "@playwright/test";

// The extension panel tests use routed Jobplanet pages and need no app server.
export default defineConfig({
  testDir: "./e2e",
  testMatch: "jobplanet-selection.spec.ts",
  reporter: "list",
  use: { screenshot: "only-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
  ],
});
