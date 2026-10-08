// QA-008 — Levanta la base de pruebas y la app en modo desarrollo contra ella.
// Uso: node tests/support/servidor.mjs <puerto>
import { spawn } from "node:child_process"
import path from "node:path"
import { RAIZ, apagarBase, envDelServidor, levantarBase } from "./entorno.mjs"

const puerto = Number(process.argv[2] ?? 3100)
levantarBase()

const next = spawn(
  process.execPath,
  [path.join(RAIZ, "node_modules/next/dist/bin/next"), "dev", "-p", String(puerto), "-H", "127.0.0.1"],
  { cwd: RAIZ, env: envDelServidor(puerto), stdio: "inherit" },
)

let cerrando = false
function cerrar(codigo) {
  if (cerrando) return
  cerrando = true
  next.kill("SIGTERM")
  apagarBase()
  process.exit(codigo)
}
for (const senal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(senal, () => cerrar(0))
next.on("exit", (codigo) => cerrar(codigo ?? 0))
