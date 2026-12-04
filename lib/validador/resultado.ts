import { z } from "zod"

/**
 * Lo que contesta el validador (Estocolmo). La forma quedó fija con su primer
 * resultado real (La Esquina Marisquera, 22 nov 2026): un veredicto por lead y
 * un renglón por componente con estado, acción sugerida y la evidencia de los
 * dos lados. Se valida lo que carga peso para publicar (veredicto y
 * componentes) y lo demás pasa con passthrough: un campo nuevo suyo no debe
 * tirar un resultado válido.
 *
 * `resultado_raw` guarda SIEMPRE el cuerpo tal cual llegó; `resultado` guarda
 * lo que pasó por este esquema.
 */
export const LIMITE_BYTES = 512 * 1024

/** Un criterio citado como evidencia externa, con su opción y captura. */
const CriterioEvidenciaSchema = z
  .object({
    id: z.string().min(1).max(50),
    // Estocolmo devuelve la opción como string ("2"); el contrato la manda como número.
    opcion: z.union([z.number().int(), z.string().max(10)]).nullish(),
    tono: z.string().max(20).nullish(),
    url: z.string().max(2000).nullish(),
  })
  .passthrough()

export const ComponenteValidadoSchema = z
  .object({
    componente: z.string().min(1).max(100),
    estado: z.string().min(1).max(50),
    fuerza: z.string().max(50).nullish(),
    accionSugerida: z.string().max(2000).nullish(),
    evidenciaExterna: z
      .object({
        tono: z.string().max(20).nullish(),
        estado: z.string().max(50).nullish(),
        productores: z
          .array(
            z
              .object({
                id: z.string().max(50),
                tono: z.string().max(20).nullish(),
                estado: z.string().max(50).nullish(),
                criterios: z.array(CriterioEvidenciaSchema).max(30).optional(),
              })
              .passthrough(),
          )
          .max(5)
          .optional(),
        criteriosDescartados: z.array(z.string().max(50)).max(30).optional(),
      })
      .passthrough()
      .nullish(),
    evidenciaInterna: z.object({ presente: z.boolean() }).passthrough().nullish(),
    correlacionadoCon: z.array(z.string().max(100)).max(20).optional(),
    discrepanciaDeGrado: z.unknown().nullish(),
  })
  .passthrough()

export const ResultadoValidadorSchema = z
  .object({
    version: z.union([z.number().int(), z.string().min(1)]),
    duracion_s: z.number().int().min(0).max(86_400).optional(),
    errores: z.array(z.string().max(500)).max(50).optional(),
    veredicto: z.string().max(100).optional(),
    validadoAt: z.string().max(40).optional(),
    componentes: z.array(ComponenteValidadoSchema).max(50).optional(),
    descartados: z.array(z.unknown()).max(50).optional(),
    motivoEspera: z.string().max(2000).optional(),
    versionCatalogo: z.union([z.number().int(), z.string().max(10)]).optional(),
  })
  .passthrough()

export type ResultadoValidador = z.infer<typeof ResultadoValidadorSchema>
export type ComponenteValidado = z.infer<typeof ComponenteValidadoSchema>

/**
 * Un `veredicto: "en_espera"` es «todavía no puedo» (payload ilegible, falta
 * un lado), no un resultado: se guarda como traza pero NO cierra la
 * validación, para que el resultado real de después no choque con el 409.
 */
export function esResultadoFinal(r: ResultadoValidador): boolean {
  return r.veredicto !== "en_espera"
}

/**
 * Un resultado sólo se puede PUBLICAR (volverse el diagnóstico que ve el
 * negocio) si además de final trae componentes con qué pintar la página. Un
 * final sin componentes se guarda y se deja a revisión del admin.
 */
export function esPublicable(r: ResultadoValidador): boolean {
  return esResultadoFinal(r) && Array.isArray(r.componentes) && r.componentes.length > 0
}
