import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: /e2e\.spec\.ts$/,
  workers: 1,
  timeout: 180000,
  use: {
    baseURL: "http://localhost:3169",
    launchOptions: { channel: "chrome" },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run start -- -p 3169",
    url: "http://localhost:3169",
    reuseExistingServer: false,
    timeout: 90000,
  },
});
