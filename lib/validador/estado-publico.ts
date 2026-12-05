import { prisma } from "@/lib/prisma"
import { sendValidacionNotification } from "@/lib/email"
import { ResultadoValidadorSchema, type ResultadoValidador } from "@/lib/validador/resultado"
import { MAX_INTENTOS, esReintentable, reintentarValidacion } from "@/lib/validador/reintentar"

/**
 * La fase del diagnóstico que ve el negocio, derivada de la última Validacion
 * del lead. No se guarda en ningún lado a propósito: guardarla duplicaría la
 * máquina de estados de Validacion y habría que mantener las dos sincronizadas.
 *
 * - `directo`: no hay validación de por medio; el flujo de siempre.
 * - `validando`: el encargo está con Estocolmo y aún no vence la espera.
 * - `validado`: su resultado está publicado; ES el diagnóstico visible.
 * - `provisional`: se muestra el diagnóstico interno marcado como provisional
 *   (venció la espera, llegó un en_espera, falló el envío, o el resultado
 *   espera la aprobación manual del admin).
 */
export const ESPERA_MAXIMA_MS = 5 * 60 * 1000

export type FaseDiagnostico =
  | { fase: "directo" }
  | { fase: "validando"; desde: string }
  | { fase: "validado"; resultado: ResultadoValidador; publicadoAt: string; validacionId: string }
  | { fase: "provisional"; motivo: "timeout" | "en_espera" | "fallida" | "revision_manual" | "rechazada" }

export async function faseDiagnostico(leadId: string): Promise<FaseDiagnostico> {
  const v = await prisma.validacion.findFirst({
    where: { lead_id: leadId },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      estado: true,
      created_at: true,
      enviado_at: true,
      publicado_at: true,
      resultado: true,
      aviso_admin_at: true,
      intentos: true,
    },
  })
  if (!v) return { fase: "directo" }

  if (v.publicado_at) {
    const parsed = ResultadoValidadorSchema.safeParse(v.resultado)
    if (parsed.success) {
      return { fase: "validado", resultado: parsed.data, publicadoAt: v.publicado_at.toISOString(), validacionId: v.id }
    }
    // Publicada pero ilegible no debería pasar; mejor provisional que una página rota.
    return { fase: "provisional", motivo: "revision_manual" }
  }

  // Varada (pendiente sin enviar, o fallida con intentos de sobra): el sondeo
  // de la pantalla de espera es el mejor momento para reintentar — hay
  // alguien mirando. El candado de intentos en reintentarValidacion evita
  // dobles envíos entre sondeos concurrentes, y el tope MAX_INTENTOS corta.
  if (esReintentable(v)) {
    const completa = await prisma.validacion.findUnique({ where: { id: v.id }, select: { enviado: true } })
    const r = await reintentarValidacion({ id: v.id, intentos: v.intentos, estado: v.estado, enviado: completa?.enviado })
    if (r === "enviada") return { fase: "validando", desde: new Date().toISOString() }
    if (r === "fallida" && v.intentos + 1 < MAX_INTENTOS) {
      // Aún quedan intentos: el siguiente sondeo lo vuelve a intentar.
      return { fase: "validando", desde: (v.enviado_at ?? v.created_at).toISOString() }
    }
    // Omitida (sin webhook, o la ganó otro sondeo) o agotada: sigue la
    // lógica normal del estado en que haya quedado.
  }

  if (v.estado === "rechazada") return { fase: "provisional", motivo: "rechazada" }
  if (v.estado === "fallida") {
    await avisarUnaVez(v.id, leadId, "el envío a Estocolmo falló")
    return { fase: "provisional", motivo: "fallida" }
  }
  if (v.estado === "en_espera") {
    await avisarUnaVez(v.id, leadId, "Estocolmo contestó «en espera»")
    return { fase: "provisional", motivo: "en_espera" }
  }
  if (v.estado === "recibida") {
    await avisarUnaVez(v.id, leadId, "hay un resultado esperando tu aprobación")
    return { fase: "provisional", motivo: "revision_manual" }
  }

  // pendiente | enviada: se espera, con tope.
  const desde = v.enviado_at ?? v.created_at
  if (Date.now() - desde.getTime() < ESPERA_MAXIMA_MS) {
    return { fase: "validando", desde: desde.toISOString() }
  }
  await avisarUnaVez(v.id, leadId, "Estocolmo no contestó en 5 minutos; se mostró el provisional")
  return { fase: "provisional", motivo: "timeout" }
}

/**
 * Un solo correo al admin por validación: updateMany con aviso_admin_at IS
 * NULL hace de candado, así dos peticiones concurrentes no duplican el aviso.
 * El correo nunca tira la petición que lo originó.
 */
async function avisarUnaVez(validacionId: string, leadId: string, motivo: string) {
  try {
    const marcado = await prisma.validacion.updateMany({
      where: { id: validacionId, aviso_admin_at: null },
      data: { aviso_admin_at: new Date() },
    })
    if (marcado.count !== 1) return
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: { nombre_negocio: true, nombre: true },
    })
    await sendValidacionNotification({
      leadId,
      negocio: lead?.nombre_negocio || lead?.nombre || leadId,
      motivo,
    })
  } catch (e) {
    console.error(`[validador] aviso al admin falló (${validacionId}):`, e)
  }
}
