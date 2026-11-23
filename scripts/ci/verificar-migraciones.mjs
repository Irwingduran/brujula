// Candado de migraciones en el build de Vercel.
//
// Dos veces (PR #28 el 22 nov y PR #29 el 23 nov, y antes el PR #10 el 22 oct)
// se publicó código que lee columnas cuya migración no se había aplicado:
// producción respondió 500 hasta correr `prisma migrate deploy` a mano. El
// aviso del PR (scripts/ci/aviso-migraciones.sh) no basta porque no bloquea.
//
// Este script corre al inicio de `pnpm build`:
// - Fuera de Vercel (local, CI de tests): no hace nada — no toca la base.
// - En previews de Vercel: avisa pero no bloquea (una rama en progreso puede
//   traer su migración todavía sin aplicar, y el preview no es producción).
// - En el build de PRODUCCIÓN: si `prisma migrate status` encuentra
//   migraciones sin aplicar, el build FALLA con el comando exacto a correr.
//   Mejor un deploy que no sale que un sitio pidiendo columnas inexistentes.
import { spawnSync } from "node:child_process"

const entorno = process.env.VERCEL_ENV // "production" | "preview" | undefined
if (!process.env.VERCEL || !entorno) {
  process.exit(0)
}

const r = spawnSync("node", ["node_modules/prisma/build/index.js", "migrate", "status"], {
  encoding: "utf8",
  timeout: 60_000,
})
const salida = `${r.stdout ?? ""}\n${r.stderr ?? ""}`

if (r.status === 0) {
  console.log("[migraciones] La base está al día con prisma/migrations.")
  process.exit(0)
}

// `migrate status` sale con código distinto de 0 cuando hay pendientes, pero
// también si no pudo conectarse; se distinguen por el texto.
const hayPendientes = /have not yet been applied/i.test(salida)

if (!hayPendientes) {
  // Sin conexión o error raro: no se bloquea el build por un falso negativo,
  // pero queda gritado en el log.
  console.warn("[migraciones] No se pudo verificar el estado de la base; el build sigue:")
  console.warn(salida.trim().slice(0, 1500))
  process.exit(0)
}

const pendientes = [...salida.matchAll(/^(\d{14}_\S+)$/gm)].map((m) => m[1])
const lista = pendientes.length ? pendientes.join(", ") : "(ver lista arriba)"

if (entorno === "preview") {
  console.warn(`[migraciones] ⚠️ Migraciones sin aplicar en la base: ${lista}.`)
  console.warn("[migraciones] El preview puede fallar donde el código toque esas columnas.")
  process.exit(0)
}

console.error("")
console.error("════════════════════════════════════════════════════════════════")
console.error("[migraciones] 🛑 BUILD DETENIDO: hay migraciones sin aplicar")
console.error(`[migraciones] Pendientes: ${lista}`)
console.error("[migraciones] Desde la rama integrada, corre:")
console.error("[migraciones]     npx prisma migrate deploy")
console.error("[migraciones] y vuelve a desplegar (Redeploy). Publicar sin la")
console.error("[migraciones] migración deja producción pidiendo columnas que")
console.error("[migraciones] no existen (500), como el 22 oct y el 22-23 nov.")
console.error("════════════════════════════════════════════════════════════════")
process.exit(1)
