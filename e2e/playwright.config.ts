import { defineConfig, devices } from "@playwright/test";
import { ADMIN_URL, API_PORT, CONTROL_PORT, PUBLIC_URL, STAFF_PASSWORD } from "./tests/environment";

/** Not the development ports, so the tests can run next to `npm run dev`. */
const site = (dir: string, url: string, env: Record<string, string>) => ({
  command: `npm run build && npm run preview -- --port ${new URL(url).port} --strictPort`,
  cwd: `../apps/${dir}`,
  url,
  env,
  timeout: 120_000,
});

const API_URL = `http://localhost:${API_PORT}`;

export default defineConfig({
  testDir: "./tests",
  // One API and one database for all tests.
  workers: 1,
  timeout: 20_000,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { trace: "retain-on-failure", locale: "en-GB" },
  projects: [
    {
      name: "donations",
      testMatch: "donation.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: PUBLIC_URL },
    },
    {
      name: "donations-iphone",
      testMatch: "donation.spec.ts",
      use: { ...devices["iPhone 15"], baseURL: PUBLIC_URL },
    },
    {
      name: "staff",
      testMatch: "staff.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: ADMIN_URL },
    },
  ],
  webServer: [
    {
      command: "npx prisma generate && npx tsx test/e2e/server.ts",
      cwd: "../apps/api",
      url: `${API_URL}/api/v1/health`,
      env: {
        PORT: String(API_PORT),
        E2E_CONTROL_PORT: String(CONTROL_PORT),
        JWT_SECRET: "end-to-end-tests-only-secret-0123456789",
        SEED_STAFF_PASSWORD: STAFF_PASSWORD,
        CANCEL_PAGE_URL: `${PUBLIC_URL}/donation/cancel`,
      },
      stdout: "pipe",
      timeout: 120_000,
    },
    site("public-web", PUBLIC_URL, { API_PROXY_TARGET: API_URL }),
    site("admin-web", ADMIN_URL, { VITE_API_PROXY_TARGET: API_URL }),
  ],
});
