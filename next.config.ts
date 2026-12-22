import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.join(__dirname),
  },
  // Los e2e compilan su propio build (NEXT_DIST_DIR=.next-e2e) para no pelearse
  // por el lock de `.next` con un `next dev` abierto: sin esto, lanzar la suite
  // con el servidor de desarrollo levantado aborta con "Another next build
  // process is already running".
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  // HiGHS (solver del motor) es WebAssembly y carga `highs.wasm` desde su
  // carpeta en tiempo de ejecución: se deja fuera del bundle y se fuerza a que
  // el .wasm viaje con las funciones de Vercel.
  serverExternalPackages: ["highs"],
  outputFileTracingIncludes: {
    "/**": ["./node_modules/highs/build/highs.wasm"],
  },
};

export default nextConfig;
