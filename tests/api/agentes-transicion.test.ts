// B5 — El estado de la transición de Kioto y Estocolmo, contra la base real.
//
// La pregunta que contesta es una sola: ¿ya se puede vaciar la variable? Y lo
// que NUNCA debe hacer es filtrar su valor: la prueba siembra un valor
// reconocible en la variable y verifica que no aparece en ninguna parte.
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"
import { estadoDeTransicion } from "@/lib/agentes/estado-transicion"

const CENTINELA = "token-que-no-debe-salir-9f3a"

const haceDias = (dias: number) => new Date(Date.now() - dias * 24 * 60 * 60 * 1000)

async function credencial(agente: string, extra: Record<string, unknown> = {}) {
  return base.agenteCredencial.create({
    data: {
      agente,
      nombre: `transicion ${randomUUID().slice(0, 8)}`,
      token_hash: `hash-${randomUUID()}`,
      prefijo: randomUUID().slice(0, 8),
      permisos: agente === "kioto" ? ["visitas:read", "visitas:write"] : ["validaciones:read"],
      ...extra,
    },
  })
}

async function usoPorVariable(agente: string, dias = 1) {
  await base.auditoriaAgente.create({
    data: {
      agente,
      accion: "visita.resultado",
      resultado: "ok",
      detalle: { via: "env", permiso: "visitas:write" },
      created_at: haceDias(dias),
    },
  })
}

const de = (estados: Awaited<ReturnType<typeof estadoDeTransicion>>, agente: string) =>
  estados.find((e) => e.agente === agente)!

// Se limpia ANTES de cada prueba, no solo después. Desde el PR B la bitácora
// se escribe con `after()`, así que las filas de otro archivo de pruebas
// pueden aterrizar DESPUÉS de su propia limpieza y contarse aquí: este
// veredicto depende de cuántos usos `via: env` hay en la ventana.
async function limpiar() {
  await base.agenteCredencial.deleteMany({ where: { nombre: { contains: "transicion" } } })
  await base.auditoriaAgente.deleteMany({ where: { agente: { in: ["kioto", "estocolmo", "lisboa"] } } })
}

beforeEach(limpiar)
afterEach(limpiar)

describe("estadoDeTransicion", () => {
  it("sin credencial, dice que todavía no hay nada emitido", async () => {
    const estados = await estadoDeTransicion(base, { env: { AGENTE_VISITAS_TOKEN: CENTINELA } })
    const kioto = de(estados, "kioto")
    expect(kioto.credenciales).toHaveLength(0)
    expect(kioto.variableDefinida).toBe(true)
    expect(kioto.seguroVaciar).toBe(false)
    expect(kioto.veredicto).toContain("todavía no tiene credencial")
  })

  it("con credencial usada y cero usos por variable, dice que es seguro vaciar", async () => {
    await credencial("kioto", { last_used_at: haceDias(1) })
    const estados = await estadoDeTransicion(base, { env: { AGENTE_VISITAS_TOKEN: CENTINELA } })
    const kioto = de(estados, "kioto")
    expect(kioto.credenciales).toHaveLength(1)
    expect(kioto.usosPorVariable).toBe(0)
    expect(kioto.seguroVaciar).toBe(true)
    expect(kioto.veredicto).toBe("seguro vaciar la variable")
  })

  it("si todavía entra por la variable, NO es seguro vaciarla", async () => {
    await credencial("kioto", { last_used_at: haceDias(1) })
    await usoPorVariable("kioto", 2)
    const estados = await estadoDeTransicion(base, { env: { AGENTE_VISITAS_TOKEN: CENTINELA } })
    const kioto = de(estados, "kioto")
    expect(kioto.usosPorVariable).toBe(1)
    expect(kioto.ultimoUsoPorVariable).not.toBeNull()
    expect(kioto.seguroVaciar).toBe(false)
    expect(kioto.veredicto).toContain("sigue entrando por la variable")
  })

  it("un uso por variable de hace más de 7 días ya no cuenta", async () => {
    await credencial("kioto", { last_used_at: haceDias(1) })
    await usoPorVariable("kioto", 30)
    const estados = await estadoDeTransicion(base, { env: { AGENTE_VISITAS_TOKEN: CENTINELA } })
    expect(de(estados, "kioto").usosPorVariable).toBe(0)
    expect(de(estados, "kioto").seguroVaciar).toBe(true)
  })

  it("con credencial pero sin usarla, avisa en vez de dar luz verde", async () => {
    await credencial("kioto", { last_used_at: haceDias(30) })
    const estados = await estadoDeTransicion(base, { env: { AGENTE_VISITAS_TOKEN: CENTINELA } })
    expect(de(estados, "kioto").seguroVaciar).toBe(false)
    expect(de(estados, "kioto").veredicto).toContain("no la ha usado")
  })

  it("el veredicto NO depende de la variable del entorno local", async () => {
    // Este script corre en la máquina de quien lo invoca, donde la variable
    // casi nunca está puesta. Si el veredicto la mirara, diría «ya está
    // vacía» justo cuando en Vercel sigue puesta: el peor momento para
    // decirle a alguien que puede dejar de preocuparse.
    await credencial("estocolmo", { last_used_at: haceDias(1) })

    const sinVariable = await estadoDeTransicion(base, { env: {} })
    const conVariable = await estadoDeTransicion(base, { env: { VALIDADOR_TOKEN: CENTINELA } })

    // Mismo veredicto en los dos entornos: solo cambia el dato informativo.
    expect(de(sinVariable, "estocolmo").veredicto).toBe("seguro vaciar la variable")
    expect(de(conVariable, "estocolmo").veredicto).toBe("seguro vaciar la variable")
    expect(de(sinVariable, "estocolmo").seguroVaciar).toBe(true)
    expect(de(conVariable, "estocolmo").seguroVaciar).toBe(true)

    expect(de(sinVariable, "estocolmo").variableDefinida).toBe(false)
    expect(de(conVariable, "estocolmo").variableDefinida).toBe(true)
  })

  it("Lisboa no tiene camino por variable: nada que vaciar", async () => {
    const estados = await estadoDeTransicion(base, { env: { AGENTE_VISITAS_TOKEN: CENTINELA } })
    const lisboa = de(estados, "lisboa")
    expect(lisboa.variableDefinida).toBeNull()
    expect(lisboa.veredicto).toContain("no tiene camino por variable")
  })

  it("no ve credenciales revocadas, apagadas ni vencidas", async () => {
    await credencial("kioto", { revocada_at: new Date(), last_used_at: haceDias(1) })
    await credencial("kioto", { activo: false, last_used_at: haceDias(1) })
    await credencial("kioto", { expira_at: haceDias(1), last_used_at: haceDias(1) })
    const estados = await estadoDeTransicion(base, { env: { AGENTE_VISITAS_TOKEN: CENTINELA } })
    expect(de(estados, "kioto").credenciales).toHaveLength(0)
  })

  it("NUNCA devuelve el valor de la variable, ni el hash del token", async () => {
    const c = await credencial("kioto", { last_used_at: haceDias(1) })
    await usoPorVariable("kioto", 1)
    const estados = await estadoDeTransicion(base, { env: { AGENTE_VISITAS_TOKEN: CENTINELA } })
    const texto = JSON.stringify(estados)
    expect(texto).not.toContain(CENTINELA)
    expect(texto).not.toContain(c.token_hash)
    // El prefijo sí: es justo para reconocer cuál es cuál.
    expect(texto).toContain(c.prefijo)
  })
})
