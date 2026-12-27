import { defineConfig, devices } from "@playwright/test";

// Chromium at the size of a common Android phone.
export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  fullyParallel: true,
  use: {
    ...devices["Galaxy S9+"],
    baseURL: "http://localhost:3000",
    screenshot: "only-on-failure",
    // Set CHROMIUM_PATH to use a browser that is already installed.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: { command: "npm run start", url: "http://localhost:3000/terms", reuseExistingServer: false },
});
