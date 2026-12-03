// C3 — Las listas de valores viven en dos lados: las constantes de TypeScript
// y los CHECK de la base. Esta prueba compara los dos y falla si se
// desalinean, que es lo que pasaría la primera vez que alguien agregue un
// estado nuevo y se acuerde de un solo lado.
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { CANALES, FINALIDADES, FUENTES } from "@/lib/agentes/consentimiento"
import {
  AUTORES_BORRADOR,
  AUTORES_TIPO,
  CANALES_BORRADOR,
  ESTADOS_BORRADOR,
  ESTADOS_PLAN,
  ESTADOS_PLAN_MODULO,
  ESTADOS_TAREA,
  ORIGENES_TIPO,
  PERIODICIDADES,
  TIPOS_SENAL,
  TIPOS_TAREA,
  TRATOS,
} from "@/lib/agentes/estados"

const SQL = readFileSync(
  "prisma/migrations/20261202130000_estados_con_check/migration.sql",
  "utf8",
)

/** Los valores de un CHECK, leídos del SQL. */
function valoresDelCheck(tabla: string, columna: string) {
  const patron = new RegExp(
    `ADD CONSTRAINT "${tabla}_${columna}_check" CHECK \\("${columna}" IN \\(([^)]*)\\)\\)`,
  )
  const encontrado = SQL.match(patron)
  if (!encontrado) throw new Error(`No hay CHECK para ${tabla}.${columna} en la migración`)
  return encontrado[1]
    .split(",")
    .map((v) => v.trim().replace(/^'|'$/g, ""))
    .filter(Boolean)
}

const PARES: [string, string, readonly string[]][] = [
  ["Consentimiento", "canal", CANALES],
  ["Consentimiento", "finalidad", FINALIDADES],
  ["Consentimiento", "fuente", FUENTES],
  ["TareaSeguimiento", "tipo", TIPOS_TAREA],
  ["TareaSeguimiento", "estado", ESTADOS_TAREA],
  ["Borrador", "canal", CANALES_BORRADOR],
  ["Borrador", "estado", ESTADOS_BORRADOR],
  ["Borrador", "autor_agente", AUTORES_BORRADOR],
  ["SenalAgente", "tipo", TIPOS_SENAL],
  ["Modulo", "periodicidad", PERIODICIDADES],
  ["Plan", "estado", ESTADOS_PLAN],
  ["PlanModulo", "estado", ESTADOS_PLAN_MODULO],
  ["ContactoComercial", "trato", TRATOS],
  ["ContactoComercial", "origen_tipo", ORIGENES_TIPO],
  ["EventoComercial", "autor_tipo", AUTORES_TIPO],
]

describe("los CHECK de la base y las constantes dicen lo mismo", () => {
  for (const [tabla, columna, constante] of PARES) {
    it(`${tabla}.${columna}`, () => {
      expect([...valoresDelCheck(tabla, columna)].sort()).toEqual([...constante].sort())
    })
  }

  it("cada restricción se crea NOT VALID y después se valida", () => {
    for (const [tabla, columna] of PARES) {
      expect(SQL, `${tabla}.${columna}`).toContain(`"${tabla}_${columna}_check" CHECK`)
      expect(SQL).toContain(`ALTER TABLE "${tabla}" VALIDATE CONSTRAINT "${tabla}_${columna}_check"`)
    }
    expect(SQL).toContain("NOT VALID")
  })

  it("el encabezado trae el SQL down de cada restricción", () => {
    for (const [tabla, columna] of PARES) {
      expect(SQL, `${tabla}.${columna}`).toContain(
        `--   ALTER TABLE "${tabla}" DROP CONSTRAINT "${tabla}_${columna}_check";`,
      )
    }
  })

  it("`resultado` de las tareas se queda sin CHECK a propósito", () => {
    // La lista que propone la orden de Lisboa no la confirma el dueño todavía,
    // y una restricción incompleta haría fallar escrituras legítimas del PR4.
    expect(SQL).not.toContain("TareaSeguimiento_resultado_check")
  })

  it("no hay CHECK sobre los estados anteriores al PR3", () => {
    // Fuera de alcance: no tienen lista cerrada.
    for (const nombre of [
      "EventoComercial_tipo_check",
      "ContactoComercial_etapa_check",
      "ContactoComercial_canal_check",
      "ContactoComercial_origen_check",
      "TareaSeguimiento_creada_por_check",
      "SenalAgente_agente_check",
    ]) {
      expect(SQL, nombre).not.toContain(nombre)
    }
  })
})
