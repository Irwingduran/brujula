// QA-008 — Entorno de pruebas aislado de producción.
//
// El `.env` del repo apunta a la base de producción (Supabase) y trae llaves
// reales. Next.js lo carga para toda variable que no venga ya definida, así
// que el servidor de pruebas arranca con TODAS esas variables fijadas a
// propósito: base local, correos y Upstash vacíos, sin llave de OpenAI (las
// rutas de IA usan sus respuestas de respaldo) y las direcciones de OpenAI y
// OpenRouter apuntadas a un puerto que no existe, para que cualquier llamada que
// se escape falle en vez de cobrar.

import { spawnSync } from "node:child_process"
import { existsSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

// Las pruebas siempre se corren desde la raíz del repo (pnpm test:e2e / test:api).
export const RAIZ = process.cwd()
if (!existsSync(path.join(RAIZ, "prisma/schema.prisma"))) {
  throw new Error("Corre las pruebas desde la raíz del repo")
}
const PG_BIN = process.env.PG_BIN ?? "/opt/homebrew/opt/postgresql@17/bin"
const PG_PUERTO = 54329
const PG_DIR = path.join(tmpdir(), "brujula-pruebas-pg")
const BASE = "brujula_pruebas"
export const URL_BASE = `postgresql://postgres@127.0.0.1:${PG_PUERTO}/${BASE}`

// Credenciales de prueba: sólo existen en la base local que se borra al terminar.
// ADMIN_PRUEBA es superadmin; ADMIN_BASICO tiene rol "admin" y sirve para
// comprobar que lo de superadmin le queda cerrado (SEG-001).
export const ADMIN_PRUEBA = { email: "admin@pruebas.local", password: "pruebas-local-1234" }
export const ADMIN_BASICO = { email: "admin-basico@pruebas.local", password: "pruebas-local-1234" }

export function envDelServidor(puerto) {
  const fijas = {
    DATABASE_URL: URL_BASE,
    DIRECT_URL: URL_BASE,
    // Carpeta de compilación propia: así el `next dev` del dueño en
    // localhost:3000 y el de las pruebas pueden estar arriba a la vez.
    NEXT_DIST_DIR: ".next-pruebas",
    NEXTAUTH_URL: `http://127.0.0.1:${puerto}`,
    NEXTAUTH_SECRET: "secreto-sólo-para-pruebas-locales",
    BREVO_API_KEY: "",
    FROM_EMAIL: "",
    ADMIN_NOTIFICATION_EMAIL: "",
    ANTHROPIC_API_KEY: "",
    UPSTASH_REDIS_REST_URL: "",
    UPSTASH_REDIS_REST_TOKEN: "",
    OPENAI_API_KEY: "",
    OPENAI_BASE_URL: "http://127.0.0.1:9/v1",
    OPEN_ROUTER_KEY: "",
    OPENROUTER_BASE_URL: "http://127.0.0.1:9/v1",
    CRON_SECRET: "cron-de-pruebas",
    NEXT_PUBLIC_AGENDA_URL: "",
    NEXT_PUBLIC_PRESENCIA_GOOGLE: "",
    GOOGLE_PLACES_API_KEY: "",
    // Sin webhook el wizard no encarga visitas por fuera al agente.
    AGENTE_WEBHOOK_URL: "",
    AGENTE_WEBHOOK_KEY: "",
    AGENTE_VISITAS_TOKEN: "",
    // El validador sí lleva token en pruebas: su camino de regreso se prueba
    // completo (401, 404, 422, 200 y 409). Sin webhook no sale nada hacia él.
    VALIDADOR_TOKEN: "validador-de-pruebas",
    VALIDADOR_WEBHOOK_URL: "",
    VALIDADOR_WEBHOOK_KEY: "",
  }
  // Cualquier otra variable del .env (Brevo, Upstash, WhatsApp, llaves de
  // terceros…) se vacía, incluidas las que se agreguen en el futuro.
  const env = { ...process.env }
  for (const nombre of nombresDelEnvLocal()) env[nombre] = ""
  Object.assign(env, fijas)
  verificarQueNoEsProduccion(env.DATABASE_URL)
  verificarQueNoEsProduccion(env.DIRECT_URL)
  return env
}

function nombresDelEnvLocal() {
  const archivo = path.join(RAIZ, ".env")
  if (!existsSync(archivo)) return []
  return readFileSync(archivo, "utf8")
    .split("\n")
    .map((l) => l.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=/)?.[1])
    .filter(Boolean)
}

export function verificarQueNoEsProduccion(url) {
  if (!url || !/^postgresql:\/\/[^@]*@127\.0\.0\.1:/.test(url) || /supabase/i.test(url)) {
    throw new Error(`Las pruebas sólo corren contra la base local; se recibió otra conexión (${url ? new URL(url).host : "vacía"})`)
  }
}

function pg(bin, args, opciones = {}) {
  const r = spawnSync(path.join(PG_BIN, bin), args, {
    encoding: "utf8",
    // Sin LC_ALL, Postgres en macOS no arranca («postmaster became multithreaded»).
    env: { ...process.env, LC_ALL: "en_US.UTF-8" },
    ...opciones,
  })
  if (r.status !== 0 && !opciones.permitirFallo) {
    throw new Error(`${bin} falló: ${r.stderr || r.stdout}`)
  }
  return r
}

export function apagarBase() {
  if (existsSync(path.join(PG_DIR, "postmaster.pid"))) {
    pg("pg_ctl", ["-D", PG_DIR, "-m", "immediate", "-w", "stop"], { permitirFallo: true })
  }
  rmSync(PG_DIR, { recursive: true, force: true })
}

// Base nueva y vacía en cada corrida: migraciones, catálogo y admin de prueba.
export function levantarBase() {
  if (!existsSync(path.join(PG_BIN, "pg_ctl"))) {
    throw new Error(`No encontré Postgres 17 en ${PG_BIN}. Instálalo con: brew install postgresql@17 pgvector`)
  }
  apagarBase()
  pg("initdb", ["-D", PG_DIR, "-U", "postgres", "--auth=trust", "-E", "UTF8", "--locale=C"])
  // Sólo TCP en 127.0.0.1: nada escucha hacia la red y no hay socket de archivo.
  pg("pg_ctl", [
    "-D", PG_DIR, "-w", "-l", path.join(PG_DIR, "servidor.log"),
    "-o", `-p ${PG_PUERTO} -c listen_addresses=127.0.0.1 -c unix_socket_directories=''`,
    "start",
  ])
  pg("createdb", ["-h", "127.0.0.1", "-p", String(PG_PUERTO), "-U", "postgres", BASE])

  const env = envDelServidor(0)
  const correr = (args) => {
    const r = spawnSync(process.execPath, args, { cwd: RAIZ, env, encoding: "utf8" })
    if (r.status !== 0) throw new Error(`${args.join(" ")} falló:\n${r.stdout}\n${r.stderr}`)
    return r.stdout
  }
  const prisma = path.join(RAIZ, "node_modules/prisma/build/index.js")
  const salida = correr([prisma, "migrate", "deploy"])
  if (!salida.includes(`127.0.0.1:${PG_PUERTO}`)) {
    throw new Error("prisma migrate deploy no apuntó a la base local; se detienen las pruebas")
  }
  const tsx = path.join(RAIZ, "node_modules/tsx/dist/cli.mjs")
  correr([tsx, "prisma/seed.ts"])
  correr([tsx, "tests/support/sembrar.ts"])
}
