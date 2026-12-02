// A6 — El secreto del cron se compara sin filtrar por tiempo ni por largo.
import { afterEach, describe, expect, it } from "vitest"
import { cronAutorizado } from "@/lib/auth/cron"

const original = process.env.CRON_SECRET
afterEach(() => {
  if (original === undefined) delete process.env.CRON_SECRET
  else process.env.CRON_SECRET = original
})

const pedir = (authorization?: string) =>
  new Request("http://x/api/cron/purge", {
    headers: authorization ? { authorization } : {},
  })

describe("cronAutorizado", () => {
  it("sin CRON_SECRET configurado rechaza todo", () => {
    delete process.env.CRON_SECRET
    expect(cronAutorizado(pedir("Bearer lo-que-sea"))).toBe(false)
    expect(cronAutorizado(pedir())).toBe(false)
  })

  it("acepta el secreto correcto", () => {
    process.env.CRON_SECRET = "secreto-del-cron"
    expect(cronAutorizado(pedir("Bearer secreto-del-cron"))).toBe(true)
  })

  it("rechaza el equivocado, el de otro largo y el header mal formado", () => {
    process.env.CRON_SECRET = "secreto-del-cron"
    expect(cronAutorizado(pedir("Bearer secreto-del-cro"))).toBe(false)
    expect(cronAutorizado(pedir("Bearer secreto-del-cronX"))).toBe(false)
    expect(cronAutorizado(pedir("Bearer "))).toBe(false)
    expect(cronAutorizado(pedir("secreto-del-cron"))).toBe(false)
    expect(cronAutorizado(pedir("Basic secreto-del-cron"))).toBe(false)
    expect(cronAutorizado(pedir())).toBe(false)
  })

  it("un secreto de largo distinto no truena (se comparan sus hashes)", () => {
    process.env.CRON_SECRET = "corto"
    expect(cronAutorizado(pedir("Bearer un-secreto-muchísimo-más-largo"))).toBe(false)
  })
})
