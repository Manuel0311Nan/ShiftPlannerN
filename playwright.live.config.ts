import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";

// Live testing (docs/PLAN-live-testing.md). Siempre contra la rama de Neon de
// `.env.test`: nunca contra la base de desarrollo.
loadEnv({ path: ".env.test", override: true, quiet: true });
loadEnv({ path: ".env", quiet: true });

if (!process.env.DATABASE_URL?.includes("ep-divine-smoke")) {
  throw new Error("El live testing solo corre contra la rama live-testing de .env.test");
}

const PORT = Number(process.env.LIVE_PORT ?? 3200);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./live",
  timeout: 600_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    locale: "es-ES",
    // El navegador siempre en España: así se ve qué hora le sale al usuario
    // aunque el servidor corra en UTC (LIVE TZ=UTC simula Vercel).
    timezoneId: "Europe/Madrid",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: process.env.LIVE_SKIP_BUILD
      ? `npm run start -- --port ${PORT}`
      : `npm run build && npm run start -- --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 400_000,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      EMAIL_TRANSPORT: "noop",
      NEXT_DIST_DIR: ".next-live",
      APP_URL: BASE_URL,
      AUTH_URL: BASE_URL,
      AUTH_TRUST_HOST: "true",
    },
  },
});
