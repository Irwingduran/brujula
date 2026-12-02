// M-3 — El cierre del login sin Upstash es deliberado; lo que faltaba era
// enterarse antes de desplegarlo. Estas pruebas cubren el candado del build,
// el aviso del arranque y el resumen que ve el dueño.
import { afterEach, describe, expect, it, vi } from "vitest"
import { spawnSync } from "node:child_process"
import { diagnosticoEntornoLogin, estadoEntorno, evaluarEntorno } from "@/lib/auth/entorno-login.mjs"

const COMPLETO = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  NEXTAUTH_SECRET: "s",
  CRON_SECRET: "c",
  UPSTASH_REDIS_REST_URL: "u",
  UPSTASH_REDIS_REST_TOKEN: "t",
}
const sin = (...claves: string[]) => {
  const env: Record<string, string | undefined> = { ...COMPLETO }
  for (const k of claves) delete env[k]
  return env
}

describe("evaluarEntorno", () => {
  it("fuera de Vercel no dice nada (local y CI no cambian)", () => {
    expect(evaluarEntorno({})).toEqual({ errores: [], avisos: [] })
    expect(evaluarEntorno({ VERCEL_ENV: "production" })).toEqual({ errores: [], avisos: [] })
  })

  it("producción completa, sin errores ni avisos", () => {
    expect(evaluarEntorno(COMPLETO)).toEqual({ errores: [], avisos: [] })
  })

  it("producción sin Upstash es error", () => {
    const r = evaluarEntorno(sin("UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"))
    expect(r.errores).toHaveLength(1)
    expect(r.errores[0]).toContain("UPSTASH_REDIS_REST_URL")
    expect(r.errores[0]).toContain("ADMIN_LOGIN_SIN_REDIS")
  })

  it("con la salida de emergencia no hay error, pero sí aviso", () => {
    const r = evaluarEntorno({ ...sin("UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"), ADMIN_LOGIN_SIN_REDIS: "permitir" })
    expect(r.errores).toEqual([])
    expect(r.avisos.join(" ")).toContain("apagado")
  })

  it("en preview lo mismo es aviso, no error", () => {
    const r = evaluarEntorno({ ...sin("UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"), VERCEL_ENV: "preview" })
    expect(r.errores).toEqual([])
    expect(r.avisos).toHaveLength(1)
  })

  it("producción sin NEXTAUTH_SECRET es error; sin CRON_SECRET solo aviso", () => {
    expect(evaluarEntorno(sin("NEXTAUTH_SECRET")).errores).toHaveLength(1)
    const soloCron = evaluarEntorno(sin("CRON_SECRET"))
    expect(soloCron.errores).toEqual([])
    expect(soloCron.avisos.join(" ")).toContain("CRON_SECRET")
  })

  it("no devuelve valores de variables, solo nombres", () => {
    const centinela = "valor-que-no-debe-salir-9f3a"
    const r = evaluarEntorno({
      VERCEL: "1",
      VERCEL_ENV: "production",
      NEXTAUTH_SECRET: centinela,
      UPSTASH_REDIS_REST_URL: centinela,
    })
    expect(JSON.stringify(r)).not.toContain(centinela)
  })
})

describe("diagnosticoEntornoLogin (aviso del arranque)", () => {
  afterEach(() => vi.restoreAllMocks())

  it("fuera de producción no dice nada", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    diagnosticoEntornoLogin({ VERCEL_ENV: "preview" })
    expect(error).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it("producción sin Upstash grita, y no imprime valores", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const centinela = "token-secreto-8c21"
    diagnosticoEntornoLogin({ VERCEL_ENV: "production", NEXTAUTH_SECRET: centinela })
    expect(error).toHaveBeenCalledTimes(1)
    expect(String(error.mock.calls[0][0])).not.toContain(centinela)
    expect(String(error.mock.calls[0][0])).toContain("CERRADO")
  })

  it("con la emergencia puesta avisa en vez de gritar", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    diagnosticoEntornoLogin({ VERCEL_ENV: "production", ADMIN_LOGIN_SIN_REDIS: "permitir" })
    expect(error).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it("producción configurada no dice nada", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    diagnosticoEntornoLogin(COMPLETO)
    expect(error).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })
})

describe("estadoEntorno (lo que ve el dueño)", () => {
  it("son booleanos, nunca valores", () => {
    const centinela = "valor-secreto-4b7d"
    const estado = estadoEntorno({
      UPSTASH_REDIS_REST_URL: centinela,
      UPSTASH_REDIS_REST_TOKEN: centinela,
      NEXTAUTH_SECRET: centinela,
    })
    expect(estado).toEqual({
      upstash: true,
      loginSinRedisPermitido: false,
      nextauthSecret: true,
      cronSecret: false,
    })
    expect(JSON.stringify(estado)).not.toContain(centinela)
  })
})

describe("el script del build", () => {
  const correr = (env: Record<string, string>) =>
    spawnSync(process.execPath, ["scripts/ci/verificar-entorno.mjs"], {
      encoding: "utf8",
      // Un entorno mínimo a propósito: así la prueba controla exactamente qué
      // variables ve el script.
      env: { PATH: process.env.PATH ?? "", NODE_ENV: "test", ...env } as NodeJS.ProcessEnv,
    })

  it("fuera de Vercel sale bien y callado", () => {
    const r = correr({})
    expect(r.status).toBe(0)
    expect(`${r.stdout}${r.stderr}`.trim()).toBe("")
  })

  it("en producción sin Upstash DETIENE el build", () => {
    const r = correr({ VERCEL: "1", VERCEL_ENV: "production", NEXTAUTH_SECRET: "s", CRON_SECRET: "c" })
    expect(r.status).toBe(1)
    expect(r.stderr).toContain("BUILD DETENIDO")
  })

  it("en preview avisa pero no detiene", () => {
    const r = correr({ VERCEL: "1", VERCEL_ENV: "preview", NEXTAUTH_SECRET: "s", CRON_SECRET: "c" })
    expect(r.status).toBe(0)
    expect(r.stderr).toContain("⚠️")
  })

  it("con la salida de emergencia el build pasa, con aviso", () => {
    const r = correr({ VERCEL: "1", VERCEL_ENV: "production", NEXTAUTH_SECRET: "s", CRON_SECRET: "c", ADMIN_LOGIN_SIN_REDIS: "permitir" })
    expect(r.status).toBe(0)
    expect(r.stderr).toContain("apagado")
  })

  it("nunca imprime el valor de una variable", () => {
    const centinela = "centinela-del-build-7a2f"
    const r = correr({ VERCEL: "1", VERCEL_ENV: "production", NEXTAUTH_SECRET: centinela, UPSTASH_REDIS_REST_URL: centinela })
    expect(`${r.stdout}${r.stderr}`).not.toContain(centinela)
  })
})
