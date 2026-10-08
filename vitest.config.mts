import { defineConfig } from "vitest/config"
import path from "node:path"
import { fileURLToPath } from "node:url"

// QA-008 — Pruebas de API contra la app real y una base local que se crea y se
// borra en cada corrida (ver tests/support/entorno.mjs). Nunca toca producción.
export default defineConfig({
  resolve: { alias: { "@": path.dirname(fileURLToPath(import.meta.url)) } },
  test: {
    include: ["tests/api/**/*.test.ts"],
    globalSetup: ["tests/support/vitest-servidor.ts"],
    // Comparten base y servidor: un archivo a la vez.
    fileParallelism: false,
    testTimeout: 60_000,
  },
})
