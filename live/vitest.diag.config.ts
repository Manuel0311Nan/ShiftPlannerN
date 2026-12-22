import path from "node:path";
import { defineConfig } from "vitest/config";

// Diagnóstico del solver con los clientes del live testing (sin BD ni servidor):
// npx vitest run -c live/vitest.diag.config.ts
export default defineConfig({
  root: path.join(__dirname, ".."),
  resolve: { tsconfigPaths: true },
  test: { environment: "node", include: [process.env.DIAG ?? "live/**/*.diag.ts"], testTimeout: 600_000 },
});
