import { z } from "zod"

/**
 * Lo que contesta el validador. Valente todavía no fijó la forma de su
 * resultado —el contrato v4 define lo que se le MANDA—, así que esto acepta
 * cualquier objeto con una versión declarada y lo guarda tal cual.
 *
 * Mientras no haya taxonomía acordada, `resultado` es el mismo cuerpo que
 * `resultado_raw`: no se inventa una estructura para después tener que
 * migrarla. Cuando Valente pase su esquema, se valida aquí y lo depurado deja
 * de ser un paso a través.
 */
export const LIMITE_BYTES = 512 * 1024

export const ResultadoValidadorSchema = z
  .object({
    version: z.union([z.number().int(), z.string().min(1)]),
    duracion_s: z.number().int().min(0).max(86_400).optional(),
    errores: z.array(z.string().max(500)).max(50).optional(),
    veredicto: z.string().max(100).optional(),
  })
  .passthrough()

export type ResultadoValidador = z.infer<typeof ResultadoValidadorSchema>

/**
 * Un `veredicto: "en_espera"` es «todavía no puedo» (payload ilegible, falta
 * un lado), no un resultado: se guarda como traza pero NO cierra la
 * validación, para que el resultado real de después no choque con el 409.
 */
export function esResultadoFinal(r: ResultadoValidador): boolean {
  return r.veredicto !== "en_espera"
}
