// QA-008 — Levanta la base de pruebas y la app para las pruebas de API de Vitest.
import { spawn } from "node:child_process"

export const PUERTO_API = 3101

async function esperar(url: string, ms: number) {
  const limite = Date.now() + ms
  while (Date.now() < limite) {
    try {
      if ((await fetch(url)).ok) return
    } catch {
      // aún no arranca
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error(`El servidor de pruebas no respondió en ${url}`)
}

export default async function setup() {
  const servidor = spawn(process.execPath, ["tests/support/servidor.mjs", String(PUERTO_API)], {
    stdio: ["ignore", "ignore", "inherit"],
  })
  await esperar(`http://127.0.0.1:${PUERTO_API}/api/auth/csrf`, 240_000)
  return async () => {
    await new Promise<void>((listo) => {
      servidor.once("exit", () => listo())
      servidor.kill("SIGTERM")
    })
  }
}
