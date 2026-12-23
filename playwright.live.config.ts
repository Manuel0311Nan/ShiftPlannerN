import { existsSync, readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv, parse } from "dotenv";

// Live testing (docs/PLAN-live-testing.md). Siempre contra la rama de Neon de
// `.env.test`: nunca contra la base de desarrollo.
loadEnv({ path: ".env.test", override: true, quiet: true });
loadEnv({ path: ".env", quiet: true });

// El live testing borra y siembra datos, así que se exige que la base venga de
// `.env.test` y no sea la de `.env`. Se compara el endpoint de Neon (host sin
// `-pooler`) y no un nombre fijo: el host cambia cada vez que se recrea la rama.
function endpoint(url: string | undefined): string | undefined {
  return url ? new URL(url).hostname.replace("-pooler", "") : undefined;
}
function leerEnv(path: string): Record<string, string> {
  return existsSync(path) ? parse(readFileSync(path)) : {};
}
const live = leerEnv(".env.test");
const dev = leerEnv(".env");
for (const clave of ["DATABASE_URL", "DIRECT_URL"] as const) {
  if (!live[clave]) {
    throw new Error(`El live testing necesita ${clave} en .env.test (rama live-testing de Neon)`);
  }
  if (endpoint(live[clave]) === endpoint(dev.DATABASE_URL)) {
    throw new Error(`${clave} de .env.test apunta a la base de desarrollo de .env`);
  }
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
