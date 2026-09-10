"use server"

import { getServerSession } from "next-auth"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { CUPONES } from "@/lib/origen"
import { importarVisitasCsv } from "@/lib/visitas/importar"
import { vincularVisitasPendientes, vincularManual, desvincular } from "@/lib/visitas/vincular"
import { regenerarDiagnostico } from "@/lib/diagnostico/regenerar"

const RUTA = "/admin/expo"

/**
 * El middleware sólo cubre /admin/*; las server actions llegan por POST a la
 * misma ruta, pero se verifica la sesión igual para no depender de eso.
 */
async function exigirSesion() {
  const session = await getServerSession()
  if (!session) redirect("/admin/login")
}

function volver(params: Record<string, string>) {
  revalidatePath(RUTA)
  redirect(`${RUTA}?${new URLSearchParams(params).toString()}`)
}

export async function importarVisitasAction(formData: FormData) {
  await exigirSesion()
  const archivo = formData.get("archivo")
  if (!(archivo instanceof File) || archivo.size === 0) volver({ error: "Elige el CSV exportado desde visita.html." })
  const texto = await (archivo as File).text()
  try {
    const resultado = await importarVisitasCsv(texto, CUPONES.EXPOPYME.origen)
    const { vinculadas } = await vincularVisitasPendientes()
    volver({
      importado: `${resultado.nuevas} nuevas, ${resultado.actualizadas} actualizadas, ${vinculadas} vinculadas a un lead`,
      ...(resultado.errores.length
        ? { error: `${resultado.errores.length} filas no se pudieron leer: ${resultado.errores.map((e) => `fila ${e.fila} (${e.negocio || "sin nombre"}): ${e.error}`).join(" · ")}` }
        : {}),
    })
  } catch (error) {
    if (isRedirect(error)) throw error
    console.error("Error importando visitas:", error)
    volver({ error: "No se pudo importar el CSV. Revisa que sea el archivo que exporta visita.html." })
  }
}

export async function vincularVisitaAction(formData: FormData) {
  await exigirSesion()
  const visitaId = String(formData.get("visitaId") ?? "")
  const leadId = String(formData.get("leadId") ?? "")
  if (!visitaId || !leadId) volver({ error: "Elige un lead para vincular." })
  await vincularManual(visitaId, leadId)
  volver({ ok: "Visita vinculada. Si el lead ya tenía diagnóstico, regenéralo para que retome la tarjeta." })
}

export async function desvincularVisitaAction(formData: FormData) {
  await exigirSesion()
  const visitaId = String(formData.get("visitaId") ?? "")
  if (!visitaId) volver({ error: "Visita no encontrada." })
  await desvincular(visitaId)
  volver({ ok: "Visita desvinculada." })
}

export async function regenerarDiagnosticoAction(formData: FormData) {
  await exigirSesion()
  const leadId = String(formData.get("leadId") ?? "")
  if (!leadId) volver({ error: "Lead no encontrado." })
  const resultado = await regenerarDiagnostico(leadId)
  if (!resultado.ok) volver({ error: resultado.error })
  revalidatePath(`/admin/leads/${leadId}`)
  volver({ ok: `Diagnóstico regenerado con la visita en ${Math.round((resultado as { ms: number }).ms / 1000)} s. El correo no se reenvía solo.` })
}

// redirect() funciona lanzando una excepción; dentro de un try/catch hay que dejarla pasar.
function isRedirect(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
}
