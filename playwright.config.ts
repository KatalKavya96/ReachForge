import { defineConfig, devices } from "@playwright/test";

Object.assign(process.env, { NODE_ENV: "test" });
process.env.DATABASE_URL ||= "postgresql://reachforge:reachforge@localhost:5432/reachforge";
process.env.REDIS_URL ||= "redis://localhost:6379";
process.env.DEMO_MODE ||= "true";
process.env.FAKE_GMAIL ||= "true";
process.env.ENCRYPTION_KEY ||= "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=";
process.env.SESSION_SECRET ||= "e2e-session-secret-that-is-longer-than-thirty-two-characters";
process.env.UNSUBSCRIBE_SIGNING_SECRET ||= "e2e-unsubscribe-secret-longer-than-thirty-two-characters";

const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure", video: "retain-on-failure" },
  webServer: {
    command: "npm run e2e:serve",
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NODE_ENV: "test",
      APP_URL: baseURL,
      DATABASE_URL: process.env.DATABASE_URL || "postgresql://reachforge:reachforge@localhost:5432/reachforge",
      REDIS_URL: process.env.REDIS_URL || "redis://localhost:6379",
      DEMO_MODE: "true",
      FAKE_GMAIL: "true",
      ENABLE_LIVE_SEND: "false",
      ADMIN_EMAIL: process.env.ADMIN_EMAIL || "admin@reachforge.local",
      ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || "local-development-password",
      ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
      SESSION_SECRET: process.env.SESSION_SECRET || "e2e-session-secret-that-is-longer-than-thirty-two-characters",
      UNSUBSCRIBE_SIGNING_SECRET: process.env.UNSUBSCRIBE_SIGNING_SECRET || "e2e-unsubscribe-secret-longer-than-thirty-two-characters",
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
