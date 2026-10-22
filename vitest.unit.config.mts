import { defineConfig } from "vitest/config"
import path from "node:path"
import { fileURLToPath } from "node:url"

// Pruebas sin servidor, base de datos ni proveedores externos.
export default defineConfig({
  resolve: { alias: { "@": path.dirname(fileURLToPath(import.meta.url)) } },
  test: { include: ["tests/unit/**/*.test.ts"] },
})
