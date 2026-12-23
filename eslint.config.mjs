import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Builds aislados de e2e y live testing (NEXT_DIST_DIR=.next-e2e / .next-live).
    ".next-*/**",
    // Informes y artefactos generados por Playwright.
    "playwright-report/**",
    "test-results/**",
    // Script suelto de diagnóstico de Playwright (CommonJS a propósito).
    "probe7.cjs",
  ]),
]);

export default eslintConfig;
