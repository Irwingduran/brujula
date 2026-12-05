import { prisma } from "@/lib/prisma"
import { getCuponActivo } from "@/lib/origen"
import { createPublicResultAccess, resolvePublicResultAccess } from "@/lib/public-result-access"
import { Logo } from "@/components/shared/logo"
import { Footer } from "@/components/landing/footer"
import { TrackingPixel } from "@/components/shared/tracking-pixel"
import { DiagnosisSummary } from "@/components/diagnosis/diagnosis-summary"
import { DiagnosisV2Renderer, DIAGNOSIS_CTA_MESSAGES } from "@/components/diagnosis/diagnosis-v2-renderer"
import { parseDiagnosticoForDisplay } from "@/lib/diagnostico/compat"
import { ResultadoCTAs } from "@/components/diagnosis/resultado-ctas"
import { ServiciosRecomendados } from "@/components/diagnosis/servicios-recomendados"
import { CopyResultLink } from "@/components/diagnosis/copy-result-link"
import { CheckCircle } from "@phosphor-icons/react/dist/ssr"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import type { DiagnosisResult, ScoreBreakdown } from "@/lib/types"
import { faseDiagnostico } from "@/lib/validador/estado-publico"
import { EsperaValidacion } from "@/components/diagnosis/espera-validacion"
import { DiagnosticoFinal } from "@/components/diagnosis/diagnostico-final"

export const metadata: Metadata = {
  title: "Tu diagnóstico",
  description: "Resultados de tu diagnóstico digital personalizado.",
  /**
   * Estas páginas contienen el diagnóstico de una persona junto con información
   * de su negocio, así que no deben aparecer en buscadores.
   *
   * Se usa `noindex` en la propia página y no un bloqueo en `robots.txt`: si la
   * ruta estuviera bloqueada, el rastreador no podría leer esta directiva y la
   * URL podría seguir listándose sin contenido. Permitir el rastreo es lo que
   * garantiza que la instrucción de no indexar se reciba y se respete.
   */
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
}

// La fase de validación cambia minuto a minuto; esta página nunca se cachea.
export const dynamic = "force-dynamic"

export default async function ResultadoPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const publicAccess = await resolvePublicResultAccess(id)

  // Los CUID históricos se canjean una sola vez por una capacidad opaca.
  // Nunca llegan al renderer como autoridad de la extensión.
  if (!publicAccess) {
    const legacyLead = await prisma.lead.findUnique({ where: { id } })
    if (!legacyLead || (!legacyLead.diagnostico && !legacyLead.diagnostico_v2) || !legacyLead.score) {
      notFound()
    }
    const token = await createPublicResultAccess(legacyLead.id)
    redirect(`/resultado/${token}`)
  }

  // Un token puede apuntar a un lead o a una visita por fuera; esta página
  // sólo sirve el resultado del wizard.
  const lead = publicAccess.lead
  if (!lead) notFound()
  if ((!lead.diagnostico && !lead.diagnostico_v2) || !lead.score) notFound()

  const score = lead.score as unknown as ScoreBreakdown
  const canRenderLegacy = Boolean(lead.diagnostico)
  const cupon = getCuponActivo(lead.cupon)

  // Desde el 22 nov 2026 el resultado del validador (Estocolmo) ES el
  // diagnóstico cuando hubo validación: `validado` lo sirve, `validando`
  // muestra la espera con sondeo, y `provisional` cae al diagnóstico interno
  // con su aviso. `directo` es el flujo de siempre (la mayoría: sin visita).
  const fase = await faseDiagnostico(lead.id)

  // La voz del dueño por componente («Nos contaste que…»), tomada del payload
  // que se le mandó a Estocolmo: es el mismo texto que generó el pipeline para
  // el dueño, así que se puede citar tal cual en la página final.
  // El JSON viene tal cual de la BD y puede ser de una versión anterior del
  // pipeline; se normaliza antes de renderizar para no romper enlaces viejos.
  // Sólo se parsea cuando la fase lo va a usar: en `validado` manda Estocolmo.
  const diagnosticoV2 =
    fase.fase !== "validado" && lead.pipeline_version === "v2" && lead.diagnostico_v2
      ? parseDiagnosticoForDisplay(lead.diagnostico_v2, lead.id)
      : null

  let evidenciaInterna: Record<string, string> = {}
  if (fase.fase === "validado") {
    const enviado = await prisma.validacion.findUnique({
      where: { id: fase.validacionId },
      select: { enviado: true },
    })
    const sintomas = (enviado?.enviado as { interno?: { sintomas?: { componente: string; evidencia: string }[] } } | null)
      ?.interno?.sintomas
    evidenciaInterna = Object.fromEntries((sintomas ?? []).map((s) => [s.componente, s.evidencia]))
  }

  return (
    <div className="min-h-screen bg-background">
      <TrackingPixel leadId={lead.id} />

      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-3xl items-center justify-center px-4 py-4">
          <Logo />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent/20">
            <CheckCircle className="h-7 w-7 text-accent" />
          </div>
          <h1 className="mt-4 font-sans text-3xl font-bold text-foreground md:text-4xl">
            {`Tu diagnóstico, ${lead.nombre}`}
          </h1>
          <p className="mt-2 text-muted-foreground">Esto es lo que encontramos después de analizar tu negocio.</p>
        </div>

        {/* El correo es el camino al enlace. Sólo si el envío no se hizo
            (sendDiagnosticoEmailOnce revierte el estado a wizard_completado
            cuando falla) se le pide a la persona que guarde esta página. */}
        {lead.estado_pipeline === "wizard_completado" && (
          <div className="mt-8">
            <CopyResultLink token={id} />
          </div>
        )}

        {fase.fase === "validando" ? (
          <EsperaValidacion token={id} />
        ) : fase.fase === "validado" ? (
          <DiagnosticoFinal
            resultado={fase.resultado}
            publicadoAt={fase.publicadoAt}
            lead={{ id: lead.id, email: lead.email, telefono: lead.telefono }}
            segmento={score.segmento}
            cupon={cupon}
            evidenciaInterna={evidenciaInterna}
          />
        ) : diagnosticoV2 ? (
          <>
            {fase.fase === "provisional" && (
              <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                Este diagnóstico es provisional: lo estamos verificando desde fuera y puede ajustarse. Te avisaremos por correo si cambia algo.
              </div>
            )}
            <DiagnosisV2Renderer
              className="mt-10"
              diagnostico={diagnosticoV2}
              leadId={lead.id}
              email={lead.email}
              telefono={lead.telefono}
              segmento={score.segmento}
              cupon={cupon}
              showServices
              showCtas
            />
          </>
        ) : canRenderLegacy ? (
          <LegacyResultado lead={lead} score={score} />
        ) : (
          <UnavailableResultado lead={lead} score={score} />
        )}
      </main>

      <Footer />
    </div>
  )
}

type ResultadoLead = {
  id: string
  diagnostico: unknown
  diagnostico_ia: unknown
  email: string
  telefono: string | null
  segmento: string
  cupon?: string | null
}

type ResultadoProps = {
  lead: ResultadoLead
  score: ScoreBreakdown
}

/**
 * Último recurso: el lead existe pero ningún diagnóstico guardado se puede
 * mostrar. Se conservan las acciones para que el contacto no se pierda.
 */
function UnavailableResultado({ lead, score }: ResultadoProps) {
  return (
    <div className="mt-10 flex flex-col gap-6">
      <div className="rounded-xl border border-border bg-muted/30 p-6 text-center">
        <p className="font-semibold text-foreground">No pudimos cargar el detalle de tu diagnóstico.</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Tu información está guardada. Agenda una llamada y lo revisamos contigo.
        </p>
      </div>
      <ResultadoCTAs
        leadId={lead.id}
        email={lead.email}
        telefono={lead.telefono}
        segmento={score.segmento}
        cupon={getCuponActivo(lead.cupon)}
        ctaMessages={DIAGNOSIS_CTA_MESSAGES}
      />
    </div>
  )
}

function LegacyResultado({ lead, score }: ResultadoProps) {
  const raw = lead.diagnostico_ia as Record<string, unknown> | null
  const diagnosis = lead.diagnostico as DiagnosisResult
  const result = raw ?? {}
  const plan90 = result.plan_90_dias as { mes_1?: string; mes_2?: string; mes_3?: string } | undefined
  const plan30 = result.plan_30_60_90 as { dia_30?: string; dia_60?: string; dia_90?: string } | undefined
  const plan = plan90
    ? [plan90.mes_1 || "", plan90.mes_2 || "", plan90.mes_3 || ""]
    : plan30
      ? [plan30.dia_30 || "", plan30.dia_60 || "", plan30.dia_90 || ""]
      : [diagnosis.plan_90_dias.mes_1, diagnosis.plan_90_dias.mes_2, diagnosis.plan_90_dias.mes_3]

  return (
    <div className="mt-10 flex flex-col gap-6">
      <DiagnosisSummary
        patronNegocio={String(result.patron_negocio ?? result.diagnostico_texto ?? diagnosis.patron_negocio ?? "")}
        riesgoPrincipal={String(result.riesgo_principal ?? "")}
        cambioClave={String(result.cambio_clave ?? result.sugerencia_mejora ?? diagnosis.cambio_clave ?? "")}
        plan={plan}
      />
      <ServiciosRecomendados leadId={lead.id} />
      <ResultadoCTAs
        leadId={lead.id}
        email={lead.email}
        telefono={lead.telefono}
        segmento={score.segmento}
        cupon={getCuponActivo(lead.cupon)}
        ctaMessages={DIAGNOSIS_CTA_MESSAGES}
      />
    </div>
  )
}
