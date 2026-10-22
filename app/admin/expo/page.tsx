import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { CUPONES } from "@/lib/origen"
import { INDUSTRIES } from "@/lib/constants"
import { Phone, EnvelopeSimple, CheckCircle, VideoCamera, CaretRight, Storefront } from "@phosphor-icons/react/dist/ssr"
import { cn } from "@/lib/utils"
import { VisitasExpo, type VisitaFila } from "@/components/admin/visitas-expo"

export const dynamic = "force-dynamic"

const CAMPANA = CUPONES.EXPOPYME
const TZ = "America/Monterrey"

function industryLabel(value: string) {
  return INDUSTRIES.find((i) => i.value === value)?.label ?? value
}

function fecha(d: Date, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  return d.toLocaleDateString("es-MX", { ...opts, timeZone: TZ })
}

function hora(d: Date) {
  return d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: TZ })
}

function diaClave(d: Date) {
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: TZ })
}

/**
 * Leads que llegaron con el cupón de la expo (o con tarjeta de visita), como
 * grupo de trabajo: qué tan lejos llegaron y si ya pidieron la sesión que se
 * les prometió. Sustituye a filtrar el pipeline a mano durante el seguimiento.
 */
export default async function ExpoLeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const aviso = {
    ok: typeof params.ok === "string" ? params.ok : typeof params.importado === "string" ? `Importado: ${params.importado}.` : null,
    error: typeof params.error === "string" ? params.error : null,
  }

  const leads = await prisma.lead.findMany({
    where: { origen: CAMPANA.origen },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      nombre: true,
      email: true,
      telefono: true,
      industria: true,
      segmento: true,
      estado_pipeline: true,
      created_at: true,
      ultima_actividad_at: true,
      visita_codigo: true,
      enlace_reunion: true,
      llamada_solicitada_at: true,
      llamada_confirmada_at: true,
      madurez_digital: true,
      perfil_riesgo: true,
      public_result_access: { select: { last_used_at: true }, where: { revoked_at: null } },
      diagnosis_extension: { select: { estado: true, pregunta_actual: true, preguntas_totales: true, completed_at: true } },
      diagnosis_extension_events: {
        select: { event_type: true },
        where: { event_type: { in: ["extension_email_sent", "extension_call_requested", "extension_proposal_requested"] } },
      },
      visita: { select: { negocio: true, vinculo: true } },
    },
  })

  // Visitas hechas a mano en la expo, con el lead al que ya se reconocieron.
  // Un diagnóstico "retoma la tarjeta" si se generó con la visita ya vinculada
  // (presencia.visita dentro de diagnostico_v2); si no, se ofrece regenerarlo.
  const visitasDb = await prisma.visitaExterna.findMany({
    where: { campana: CAMPANA.origen },
    orderBy: { fecha: "desc" },
    include: { lead: { select: { id: true, nombre: true, email: true, diagnostico_v2: true } } },
  })
  const visitas: VisitaFila[] = visitasDb.map(({ lead, ...v }) => ({
    ...v,
    lead: lead
      ? {
          id: lead.id,
          nombre: lead.nombre,
          email: lead.email,
          tieneDiagnostico: !!lead.diagnostico_v2,
          conVisitaEnDiagnostico: !!(lead.diagnostico_v2 as { presencia?: { visita?: unknown } } | null)?.presencia?.visita,
        }
      : null,
  }))
  // Cualquier lead sin visita puede vincularse a mano (no sólo los de la expo:
  // el dueño pudo entrar sin cupón).
  const candidatos = await prisma.lead.findMany({
    where: { visita: null },
    orderBy: { created_at: "desc" },
    take: 100,
    select: { id: true, nombre: true, email: true, created_at: true },
  })

  const rows = leads.map((lead) => {
    const eventos = new Set(lead.diagnosis_extension_events.map((e) => e.event_type))
    const ext = lead.diagnosis_extension
    const ultimaVista = lead.public_result_access
      .map((a) => a.last_used_at)
      .filter((d): d is Date => !!d)
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? null
    const pidioSesion = !!lead.llamada_solicitada_at || eventos.has("extension_call_requested")
    return {
      ...lead,
      extendido: !ext ? null : ext.estado === "completada" ? "completado" : `${ext.pregunta_actual}/${ext.preguntas_totales}`,
      correoCompleto: eventos.has("extension_email_sent"),
      propuesta: eventos.has("extension_proposal_requested"),
      pidioSesion,
      sesionAgendada: !!lead.llamada_confirmada_at,
      ultimaActividad: [lead.ultima_actividad_at, ultimaVista]
        .filter((d): d is Date => !!d)
        .sort((a, b) => b.getTime() - a.getTime())[0],
    }
  })

  const porDia = rows.reduce<Record<string, number>>((acc, r) => {
    const k = diaClave(r.created_at)
    acc[k] = (acc[k] ?? 0) + 1
    return acc
  }, {})

  const metricas = [
    ["Leads de la expo", rows.length],
    ["Los visitamos", rows.filter((r) => r.visita).length],
    ["Con teléfono", rows.filter((r) => r.telefono).length],
    ["A fondo completado", rows.filter((r) => r.extendido === "completado").length],
    ["Pidieron la sesión", rows.filter((r) => r.pidioSesion).length],
    ["Sesión agendada", rows.filter((r) => r.sesionAgendada).length],
  ] as const

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="font-sans text-2xl font-bold text-foreground">{CAMPANA.campana}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Llegaron con <code className="rounded bg-muted px-1">?cupon={CAMPANA.codigo}</code> o con tarjeta de visita.
          Se les prometió: {CAMPANA.beneficio.toLowerCase()}
          {Object.keys(porDia).length > 0 && (
            <> · {Object.entries(porDia).slice(0, 4).map(([d, n]) => `${d}: ${n}`).join(" · ")}</>
          )}
        </p>
      </div>

      {(aviso.ok || aviso.error) && (
        <div className="mb-6 space-y-2">
          {aviso.ok && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{aviso.ok}</p>}
          {aviso.error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-800">{aviso.error}</p>}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        {metricas.map(([label, value]) => (
          <section key={label} className="rounded-xl border border-border bg-card p-5">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{value}</p>
          </section>
        ))}
      </div>

      <div className="mt-8 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Lead</th>
              <th className="px-4 py-3 font-medium">Negocio</th>
              <th className="px-4 py-3 font-medium">Segmento</th>
              <th className="px-4 py-3 font-medium">A fondo</th>
              <th className="px-4 py-3 font-medium">Correo completo</th>
              <th className="px-4 py-3 font-medium">Sesión</th>
              <th className="px-4 py-3 font-medium">Llegó</th>
              <th className="px-4 py-3 font-medium">Última actividad</th>
              <th className="px-2 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                <td className="px-4 py-3">
                  <Link href={`/admin/leads/${r.id}`} className="font-medium text-foreground hover:text-primary">
                    {r.nombre}
                  </Link>
                  <div className="text-xs text-muted-foreground">{r.email}</div>
                  {r.telefono ? (
                    <a href={`https://wa.me/${r.telefono.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline">
                      <Phone className="h-3 w-3" weight="fill" /> {r.telefono}
                    </a>
                  ) : (
                    <div className="mt-0.5 text-xs text-muted-foreground/60">Sin teléfono</div>
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {industryLabel(r.industria)}
                  {r.madurez_digital != null && (
                    <div className="text-xs text-muted-foreground/70">
                      Madurez {r.madurez_digital}/5{r.perfil_riesgo ? ` · riesgo ${r.perfil_riesgo}` : ""}
                    </div>
                  )}
                  {r.visita ? (
                    <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-primary">
                      <Storefront className="h-3 w-3" weight="fill" /> Visitado: {r.visita.negocio}
                    </div>
                  ) : r.visita_codigo ? (
                    <div className="text-xs text-primary">Tarjeta {r.visita_codigo}</div>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    r.segmento === "HOT" ? "bg-red-100 text-red-800" :
                    r.segmento === "WARM" ? "bg-amber-100 text-amber-800" : "bg-blue-100 text-blue-800")}>
                    {r.segmento}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {r.extendido === "completado" ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle className="h-4 w-4" weight="fill" /> Completado</span>
                  ) : r.extendido ? (
                    <span className="text-amber-700">Pregunta {r.extendido}</span>
                  ) : (
                    <span className="text-muted-foreground/60">No empezó</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {r.correoCompleto ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700"><EnvelopeSimple className="h-4 w-4" weight="fill" /> Enviado</span>
                  ) : (
                    <span className="text-muted-foreground/60">—</span>
                  )}
                  {r.propuesta && <div className="text-xs text-muted-foreground">Pidió propuesta</div>}
                </td>
                <td className="px-4 py-3">
                  {r.sesionAgendada ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <VideoCamera className="h-4 w-4" weight="fill" />
                      {r.llamada_confirmada_at ? fecha(r.llamada_confirmada_at, { weekday: "short", day: "numeric", month: "short" }) : "Confirmada"}
                    </span>
                  ) : r.pidioSesion ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">La pidió, falta confirmar</span>
                  ) : (
                    <span className="text-muted-foreground/60">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                  {fecha(r.created_at)} {hora(r.created_at)}
                </td>
                <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                  {fecha(r.ultimaActividad)} {hora(r.ultimaActividad)}
                </td>
                <td className="px-2 py-3">
                  <Link href={`/admin/leads/${r.id}`} aria-label={`Abrir ${r.nombre}`}>
                    <CaretRight className="h-4 w-4 text-muted-foreground/50" />
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  Todavía no llega ningún lead con el cupón. La URL de la expo es <code className="rounded bg-muted px-1">somosbrujula.com.mx/expo</code>.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <VisitasExpo visitas={visitas} candidatos={candidatos} />
    </div>
  )
}
