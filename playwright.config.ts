import { defineConfig, devices } from "@playwright/test"

// QA-008 — Recorridos en el navegador contra una base local que se crea y se
// borra en cada corrida (ver tests/support/entorno.mjs). Nunca toca producción.
const PUERTO = 3100

export default defineConfig({
  testDir: "./tests/e2e",
  // Una sola base compartida: las pruebas corren en orden, sin paralelismo.
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  globalTeardown: "./tests/support/cierre.ts",
  use: {
    baseURL: `http://127.0.0.1:${PUERTO}`,
    trace: "retain-on-failure",
    locale: "es-MX",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `node tests/support/servidor.mjs ${PUERTO}`,
    url: `http://127.0.0.1:${PUERTO}/api/auth/csrf`,
    timeout: 240_000,
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "pipe",
  },
})
