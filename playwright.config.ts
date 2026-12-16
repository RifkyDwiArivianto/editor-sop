import { defineConfig } from "@playwright/test";

// Di lingkungan tanpa unduhan browser, arahkan ke Chromium sendiri: CHROMIUM_PATH=/path/chromium CHROMIUM_ARGS="--no-sandbox ..."
const executablePath = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: "e2e",
  timeout: 40_000,
  workers: 1,
  use: {
    baseURL: "http://localhost:3111",
    launchOptions: executablePath ? { executablePath, args: process.env.CHROMIUM_ARGS?.split(" ").filter(Boolean) } : {},
  },
  webServer: {
    command: "npm run build && npm run start -- -p 3111",
    url: "http://localhost:3111",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
