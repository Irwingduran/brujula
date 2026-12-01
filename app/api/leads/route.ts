import { vincularPromocion } from "@/lib/comercial/events"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/require-admin"
import { createPublicResultAccess } from "@/lib/public-result-access"
import { calculateScore } from "@/lib/scoring"
import { generateDiagnosis } from "@/lib/diagnosis"
import { sendHotLeadNotification } from "@/lib/email"
import { assignSuggestedServices } from "@/lib/servicios/suggester"
import { WizardSubmissionSchema } from "@/lib/ai/contracts"
import { buildExternalContextSnapshot, buildWizardEvidence } from "@/lib/formulario/evidence"
import type { WizardData, ScoreBreakdown } from "@/lib/types"
import { clearWizardSessionCookie, getWizardSessionId } from "@/lib/wizard/session-cookie"
import { OrigenSchema, leadOrigenFields } from "@/lib/origen"
import { vincularVisitaParaLead } from "@/lib/visitas/vincular"
import { vincularVisitasAgenteALead } from "@/lib/visitas/agente"
import { limitLeadCreate } from "@/lib/rate-limit"
import { getClientIp } from "@/lib/http/client-ip"
import { versionPrivacidadConocida } from "@/lib/privacidad"
import { canalesDeLaCasilla, otorgarConsentimiento } from "@/lib/agentes/consentimiento"
 
// GET /api/leads — Solo admin: expone datos completos de todos los leads.
export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const leads = await prisma.lead.findMany({
      orderBy: { created_at: "desc" },
    })
    return NextResponse.json(leads)
  } catch (error) {
    console.error("Error al obtener leads:", error)
    return NextResponse.json({ error: "Error al obtener leads" }, { status: 500 })
  }
}

// POST /api/leads — Crear nuevo lead desde wizard
export async function POST(request: Request) {
  const { success } = await limitLeadCreate(getClientIp(request))
  if (!success) {
    return NextResponse.json({ error: "Demasiados intentos. Espera un momento." }, { status: 429 })
  }

  try {
    const body = await request.json()
    const parsedSubmission = WizardSubmissionSchema.safeParse(body.wizardData)

    if (!parsedSubmission.success) {
      // Sin esto, un 400 aquí era invisible en los logs: el cliente sólo veía
      // "respondió 400" y no había forma de saber qué campo falló sin pedirle
      // al usuario un volcado de consola. `issues` trae path + mensaje, no el
      // valor crudo enviado (salvo en errores de enum, que sí incluyen el
      // valor recibido — aceptable, son de un conjunto cerrado, no PII libre).
      console.warn("POST /api/leads — wizardData inválido:", JSON.stringify(parsedSubmission.error.issues))
      return NextResponse.json({ error: "Datos del wizard inválidos" }, { status: 400 })
    }

    // Atribución (?cupon=, ?v=, ?ref=): opcional y nunca bloquea la creación.
    const parsedOrigen = OrigenSchema.safeParse(body.origen ?? {})
    const origenFields = leadOrigenFields(parsedOrigen.success ? parsedOrigen.data : null)

    const { step1, step2, step3 } = parsedSubmission.data
    const wizardData: WizardData = {
      step1: step1 as WizardData["step1"],
      step2: step2 as WizardData["step2"],
      step3: step3 ?? null,
    }
    const evidence = buildWizardEvidence(wizardData)
    const externalContext = buildExternalContextSnapshot(wizardData)
    const score = calculateScore(wizardData)
    const diagnosis = generateDiagnosis(wizardData)

    // FORM-010: el paso 2 manda la versión de los textos que mostró y la
    // casilla. Un borrador de antes no trae ninguna y queda sin constancia.
    const avisoVersion = versionPrivacidadConocida(step2.privacidad_version)

    const lead = await prisma.lead.create({
      data: {
        nombre: step1.nombre,
        email: step2.email,
        // telefono no se recibe en el envío final del wizard (DEC-004):
        // se captura después, opcionalmente, al solicitar una llamada
        // desde /resultado/[id] (ver solicitar-llamada/route.ts, DATA-012).
        industria: step1.industria,
        tamano_empresa: step1.tamano_empresa,
        dolores_principales: step1.dolores_principales,
        herramientas_actuales: step1.herramientas_actuales,
        descripcion_problema: Object.values(step2.respuestas_branch).join(" | "),
        presupuesto: step3?.presupuesto ?? "no_definido",
        urgencia: step3?.urgencia ?? "solo_explorando",
        respuestas_branch: step2.respuestas_branch,
        respuestas_ia: step3?.respuestas_ia ?? [],
        score: score as object,
        diagnostico: diagnosis as object,
        segmento: score.segmento,
        estado_pipeline: "wizard_completado",
        url_sitio: step1.url_sitio ?? "",
        website_analisis: (step1.website_analysis ?? {}) as object,
        nombre_negocio: step1.nombre_negocio ?? null,
        ciudad: step1.ciudad ?? null,
        que_vende: step1.que_vende ?? null,
        industria_otra: step1.industria_otra,
        dolor_otro: step1.dolor_otro,
        herramienta_otra: step1.herramienta_otra,
        evidencia_json: evidence as object,
        formulario_version: "v2",
        contexto_externo_json: externalContext as object,
        ...origenFields,
        aviso_version: avisoVersion,
        consentimiento_seguimiento_at: avisoVersion && step2.pide_seguimiento === true ? new Date() : null,
      },
    })

    // PR3 — la casilla también se guarda en Consentimiento, que es donde
    // consulta el seguimiento (lib/agentes/consentimiento.ts). La columna
    // `consentimiento_seguimiento_at` del lead se sigue llenando arriba: nada
    // de lo que ya existía se reemplaza.
    //
    // OJO: como el teléfono se captura después (DEC-004), aquí SIEMPRE nace
    // solo la fila de correo. La de WhatsApp no la crea nadie todavía, y no
    // se agrega a `solicitar-llamada` por decisión propia: que dar el teléfono
    // para recibir una llamada cuente como permiso para escribir por WhatsApp
    // es una decisión del dueño (#6 y #8 del plan), no del código.
    if (lead.consentimiento_seguimiento_at) {
      try {
        for (const canal of canalesDeLaCasilla(lead)) {
          await otorgarConsentimiento({
            lead_id: lead.id,
            canal,
            otorgado_at: lead.consentimiento_seguimiento_at,
            version_aviso: lead.aviso_version,
            fuente: "wizard",
            evidencia: "Casilla marcada al terminar el diagnóstico",
          })
        }
      } catch (consentimientoError) {
        // FORM-010: la constancia nunca impide crear el lead.
        console.error("Error registrando el consentimiento por canal:", consentimientoError)
      }
    }

    // Si Brújula ya visitó este negocio (expo), se reconoce aquí para que el
    // diagnóstico que arranca enseguida retome esa tarjeta. Antes de responder
    // porque el stream se dispara en cuanto el cliente recibe el id.
    try {
      const vinculo = await vincularVisitaParaLead(lead.id)
      if (vinculo) console.log(`Lead ${lead.id} vinculado a visita externa por ${vinculo}`)
    } catch (visitaError) {
      console.error("Error cruzando lead con visita externa:", visitaError)
    }

    // DATA-011 — Promover la WizardSession de esta sesión, si existe, al
    // Lead recién creado. Marca lead_id (congela futuras escrituras a la
    // sesión) y libera la cookie. No bloquea la creación del lead si falla:
    // el diagnóstico debe completarse aunque la promoción no se registre.
    try {
      const sessionId = await getWizardSessionId()
      if (sessionId) {
        await prisma.$transaction(async tx => {
          const promoted = await tx.wizardSession.updateMany({
            where: { id: sessionId, lead_id: null },
            data: { lead_id: lead.id },
          })
          if (promoted.count) {
            await vincularPromocion(tx, sessionId, lead.id)
            await vincularVisitasAgenteALead(tx, sessionId, lead.id)
          }
        })
        await clearWizardSessionCookie()
      }
    } catch (sessionError) {
      console.error("Error promoviendo wizard session:", sessionError)
    }

    // Sugerir servicios según su perfil (no bloquea)
    try {
      await assignSuggestedServices(
        lead.id,
        lead.industria,
        lead.dolores_principales,
        lead.urgencia,
        lead.presupuesto,
      )
    } catch (svcError) {
      console.error("Error asignando servicios sugeridos:", svcError)
    }

    // El diagnóstico se envía después de persistir el resultado v2 final.
    // La notificación interna del lead HOT se conserva como operación independiente.
    try {
      const scoreData = lead.score as unknown as ScoreBreakdown

      if (lead.segmento === "HOT") {
        await sendHotLeadNotification({
          nombre: lead.nombre,
          email: lead.email,
          telefono: lead.telefono,
          id: lead.id,
          industria: lead.industria,
          score: scoreData,
        })
      }
    } catch (emailError) {
      console.error("Error enviando notificación interna:", emailError)
    }

    let publicResultToken: string | null = null
    try {
      publicResultToken = await createPublicResultAccess(lead.id)
    } catch (accessError) {
      // El formulario y Lead ya son válidos: fallar al emitir la nueva URL no
      // debe convertir una creación exitosa en 500 ni provocar duplicados.
      console.error("Error creando acceso público de resultado:", accessError)
    }
    return NextResponse.json({ ...lead, publicResultToken }, { status: 201 })
  } catch (error) {
    console.error("Error creando lead:", error)
    return NextResponse.json(
      { error: "Error al procesar la solicitud" },
      { status: 500 }
    )
  }
}
