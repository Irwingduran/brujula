"use client"

import { ETAPAS } from "@/lib/comercial/contracts"
import { toast } from "sonner"

import { useState } from "react"
import type { Lead, PipelineStage } from "@/lib/types"
import { PIPELINE_STAGES, INDUSTRIES, PAIN_POINTS, COMPANY_SIZES, BUDGET_RANGES, URGENCY_OPTIONS, optionDisplayLabel } from "@/lib/constants"
import { getBranchFieldLabel, getBranchOptionLabel } from "@/lib/branching"
import { CUPONES } from "@/lib/origen"
import { ScoreBadge } from "./score-badge"
import { LeadServices } from "./lead-services"
import { cn } from "@/lib/utils"
import { ArrowLeft, Envelope, Phone, Buildings, Calendar, FloppyDisk, Target, WarningCircle, ChatCircleText, TrendUp, Clock, Lightbulb, Globe, VideoCamera, PaperPlaneTilt, MagnifyingGlass, Compass, CalendarBlank, ListChecks, Ticket, ShieldCheck } from "@phosphor-icons/react"
import Link from "next/link"
import useSWR, { mutate } from "swr"
import { fetcher } from "@/lib/swr-fetcher"

interface LeadDetailProps {
  leadId: string
}

function ScoreBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = Math.round((value / max) * 100)
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium text-foreground">{value}/{max}</span>
      </div>
      <div className="h-1.5 rounded-full bg-muted">
        <div className="h-1.5 rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function getLabel(value: string, list: { value: string; label: string }[]) {
  const option = list.find((item) => item.value === value)
  return option ? optionDisplayLabel(option) : value
}

function MeetingLinkForm({ leadId, currentLink }: { leadId: string; currentLink: string }) {
  const [link, setLink] = useState(currentLink)
  const [guardando, setGuardando] = useState(false)
  const [guardado, setGuardado] = useState(false)

  async function handleSave() {
    if (!link.trim()) return
    setGuardando(true)
    try {
      const res = await fetch(`/api/leads/${leadId}/reunion`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enlace_reunion: link.trim() }),
      })
      if (res.ok) {
        setGuardado(true)
        mutate(`/api/leads/${leadId}`)
        setTimeout(() => setGuardado(false), 3000)
      }
    } catch {
      // ignore
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="space-y-2">
      <input
        type="url"
        value={link}
        onChange={(e) => setLink(e.target.value)}
        placeholder="https://meet.google.com/..."
        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
      />
      <div className="flex items-center gap-2">
        <button
          onClick={handleSave}
          disabled={guardando || !link.trim() || link === currentLink}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          <VideoCamera className="h-3.5 w-3.5" />
          {guardando ? "Guardando..." : "Guardar"}
        </button>
        {guardado && (
          <span className="text-[10px] font-medium text-emerald-600">
            ✓ Guardado
          </span>
        )}
      </div>
    </div>
  )
}

// BUG-023: abre el WhatsApp del admin con el mensaje escrito (sin score ni
// etiquetas internas) en vez de enviar por la API de Meta. Arriba recuerda si
// el lead pidió contacto, que es lo que promete la landing.
function WhatsAppButton({ leadId, telefono, pidioSeguimientoAt, pidioLlamadaAt }: {
  leadId: string
  telefono?: string | null
  pidioSeguimientoAt?: string | null
  pidioLlamadaAt?: string | null
}) {
  const [abriendo, setAbriendo] = useState(false)
  const [error, setError] = useState("")

  const permiso = pidioSeguimientoAt
    ? { texto: "Pidió seguimiento", clase: "text-green-700" }
    : pidioLlamadaAt
      ? { texto: "Pidió una llamada", clase: "text-green-700" }
      : { texto: "No pidió que lo contactaran", clase: "text-amber-700" }

  async function abrirWhatsApp() {
    setError("")
    // La pestaña se abre en el mismo clic; si se abre después del fetch, el
    // navegador la trata como ventana emergente y la bloquea.
    const ventana = window.open("about:blank", "_blank")
    setAbriendo(true)
    try {
      const res = await fetch(`/api/leads/${leadId}/whatsapp-enlace`, { method: "POST" })
      const data = await res.json()
      if (!res.ok || !data.url) throw new Error(data.error || "No pudimos armar el enlace")
      if (ventana) {
        ventana.opener = null
        ventana.location.href = data.url
      } else {
        window.location.href = data.url
      }
    } catch (e) {
      ventana?.close()
      setError(e instanceof Error ? e.message : "Error de conexión")
    } finally {
      setAbriendo(false)
    }
  }

  return (
    <div className="space-y-1">
      <p className={cn("text-[10px] font-medium", permiso.clase)}>{permiso.texto}</p>
      <button
        onClick={abrirWhatsApp}
        disabled={abriendo || !telefono}
        className="w-full rounded-lg bg-green-50 px-3 py-2 text-left text-xs font-semibold text-green-700 hover:bg-green-100 disabled:opacity-50"
      >
        {!telefono ? "Sin teléfono para WhatsApp" : abriendo ? "Abriendo WhatsApp..." : "Escribirle por WhatsApp"}
      </button>
      {error && <p className="text-[10px] text-red-600">{error}</p>}
    </div>
  )
}

export function LeadDetail({ leadId }: LeadDetailProps) {
  const { data: lead, error } = useSWR<Lead>(`/api/leads/${leadId}`, fetcher)
  const [notes, setNotes] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [generatingDevPlan, setGeneratingDevPlan] = useState(false)

  if (error) return <div className="p-8 text-center text-muted-foreground">Lead no encontrado.</div>
  if (!lead) return <div className="p-8 text-center text-muted-foreground">Cargando...</div>

  const displayNotes = notes ?? lead.notas_freelancer

  async function handlePipelineChange(stage: PipelineStage) {
    const response = await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estado_pipeline: stage }),
    })
    if (!response.ok) toast.error((await response.json()).error || "No se pudo cambiar la etapa")
    mutate(`/api/leads/${leadId}`)
  }

  async function handleGenerateDevPlan() {
    setGeneratingDevPlan(true)
    try {
      await fetch("/api/ai/dev-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId }),
      })
      mutate(`/api/leads/${leadId}`)
    } finally {
      setGeneratingDevPlan(false)
    }
  }

  async function handleSaveNotes() {
    setSaving(true)
    await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notas_freelancer: displayNotes }),
    })
    mutate(`/api/leads/${leadId}`)
    setSaving(false)
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Back */}
      <Link
        href="/admin/pipeline"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver al pipeline
      </Link>

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-sans text-2xl font-bold text-foreground">{lead.nombre}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Envelope className="h-3.5 w-3.5" />
              {lead.email}
            </span>
            <span className="flex items-center gap-1">
              <Phone className="h-3.5 w-3.5" />
              {lead.telefono || "Sin teléfono"}
            </span>
            <span className="flex items-center gap-1">
              <Buildings className="h-3.5 w-3.5" />
              {getLabel(lead.industria, [...INDUSTRIES])}
            </span>
          </div>
          {(lead.cupon || lead.origen || lead.visita_codigo) && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              {lead.cupon && (
                <span className="flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 font-medium text-accent">
                  <Ticket className="h-3 w-3" />
                  Cupón {lead.cupon}
                  {CUPONES[lead.cupon] ? ` · ${CUPONES[lead.cupon].campana}` : ""}
                </span>
              )}
              {lead.origen && !CUPONES[lead.cupon ?? ""] && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Origen: {lead.origen}</span>
              )}
              {lead.visita_codigo && (
                <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-muted-foreground">
                  Visita {lead.visita_codigo}
                </span>
              )}
            </div>
          )}
          {/* FORM-010: si pidió que le ayuden después; los leads anteriores no tienen constancia */}
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            {lead.consentimiento_seguimiento_at ? (
              <span className="font-medium text-accent">
                Pidió seguimiento el {new Date(lead.consentimiento_seguimiento_at).toLocaleDateString("es-MX")}
              </span>
            ) : lead.aviso_version ? (
              "No pidió seguimiento"
            ) : (
              "Sin constancia: llegó antes de la casilla de seguimiento"
            )}
            {lead.aviso_version && <span>· versión {lead.aviso_version}</span>}
          </p>
        </div>
        {lead.score && <ScoreBadge score={lead.score.total} segment={lead.segmento} />}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left column - details */}
        <div className="flex flex-col gap-6 lg:col-span-2">
          {/* Professional Briefing (AI) */}
          {lead.briefing_profesional && (
            <div className="rounded-xl border-2 border-primary bg-primary/5 p-6 shadow-sm">
              <div className="flex items-center gap-3 mb-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-md">
                  <Target className="h-6 w-6" weight="fill" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground">Briefing Pre-Meet</h2>
                  <p className="text-xs text-muted-foreground">Generado por IA para el profesional</p>
                </div>
              </div>

              <div className="space-y-6">
                {/* Resumen */}
                <div className="rounded-lg bg-white/60 p-4 border border-primary/10">
                  <p className="text-sm font-medium text-foreground leading-relaxed">{lead.briefing_profesional.resumen_rapido}</p>
                </div>

                {/* Perfil & Señales */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Perfil del Prospecto</h3>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between border-b border-border/50 pb-1">
                        <span className="text-muted-foreground">Rol:</span>
                        <span className="font-medium text-foreground">{lead.briefing_profesional.perfil.tipo_decision_maker}</span>
                      </div>
                      <div className="flex justify-between border-b border-border/50 pb-1">
                        <span className="text-muted-foreground">Madurez Digital:</span>
                        <span className="font-medium capitalize text-foreground">{lead.briefing_profesional.perfil.madurez_digital}</span>
                      </div>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-emerald-700 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <TrendUp className="h-3.5 w-3.5" /> Señales de Compra
                    </h3>
                    <ul className="space-y-1">
                      {lead.briefing_profesional.perfil.señales_compra.map((s: string, i: number) => (
                        <li key={i} className="text-xs text-foreground flex items-start gap-1.5">
                          <span className="text-emerald-500 mt-0.5">•</span> {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Riesgos */}
                {lead.briefing_profesional.perfil.riesgos?.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-red-700 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <WarningCircle className="h-3.5 w-3.5" /> Riesgos / Objeciones
                    </h3>
                    <ul className="space-y-1">
                      {lead.briefing_profesional.perfil.riesgos.map((r: string, i: number) => (
                        <li key={i} className="text-xs text-foreground flex items-start gap-1.5">
                          <span className="text-red-500 mt-0.5">•</span> {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Website Analysis for Pro */}
                {lead.briefing_profesional.analisis_web_para_profesional && (
                  <div className="rounded-lg bg-blue-50/50 p-4 border border-blue-100">
                    <h3 className="text-xs font-bold text-blue-800 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                      <Globe className="h-4 w-4" /> Inteligencia Web
                    </h3>
                    <div className="space-y-3">
                      <div>
                        <span className="text-xs font-semibold text-muted-foreground block mb-0.5">Estado Actual</span>
                        <p className="text-sm text-foreground">{lead.briefing_profesional.analisis_web_para_profesional.estado_actual}</p>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <span className="text-xs font-semibold text-muted-foreground block mb-0.5">Quick Wins</span>
                          <ul className="space-y-1">
                            {lead.briefing_profesional.analisis_web_para_profesional.oportunidades_quick_win.map((q: string, i: number) => (
                              <li key={i} className="text-xs text-foreground flex items-start gap-1">
                                <span className="text-blue-500">•</span> {q}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <span className="text-xs font-semibold text-muted-foreground block mb-0.5">Brecha Competitiva</span>
                          <p className="text-xs text-foreground">{lead.briefing_profesional.analisis_web_para_profesional.brechas_vs_competencia}</p>
                        </div>
                      </div>
                      <div className="bg-white/80 p-2 rounded text-xs">
                        <span className="font-semibold text-primary">Tech Rec:</span> {lead.briefing_profesional.analisis_web_para_profesional.recomendacion_tecnica}
                      </div>
                    </div>
                  </div>
                )}

                {/* Talking Points */}
                <div>
                  <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
                    <ChatCircleText className="h-4 w-4" /> Talking Points
                  </h3>
                  <div className="space-y-3 bg-white/60 p-4 rounded-lg border border-border">
                    <div>
                      <span className="inline-block rounded bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary mb-1">Abrir con:</span>
                      <p className="text-sm italic text-foreground">&quot;{lead.briefing_profesional.puntos_conversacion.abrir_con}&quot;</p>
                    </div>
                    <div>
                      <span className="inline-block rounded bg-accent/10 px-2 py-0.5 text-xs font-bold text-accent mb-1">Preguntar:</span>
                      <ul className="space-y-1">
                        {lead.briefing_profesional.puntos_conversacion.profundizar.map((p: string, i: number) => (
                          <li key={i} className="text-sm text-foreground flex items-start gap-1.5">
                            <span className="text-accent mt-0.5">?</span> {p}
                          </li>
                        ))}
                      </ul>
                    </div>
                    {lead.briefing_profesional.puntos_conversacion.no_mencionar?.length > 0 && (
                      <div>
                        <span className="inline-block rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700 mb-1">Evitar:</span>
                        <ul className="space-y-0.5">
                          {lead.briefing_profesional.puntos_conversacion.no_mencionar.map((n: string, i: number) => (
                            <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                              <span className="text-red-500">✕</span> {n}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                {/* Proposal */}
                <div>
                  <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
                    <Lightbulb className="h-4 w-4" /> Propuesta Sugerida
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg bg-white/60 p-3 border border-border">
                      <div className="text-xs text-muted-foreground mb-0.5">Servicio Principal</div>
                      <div className="text-sm font-bold text-foreground">{lead.briefing_profesional.propuesta_sugerida.servicio_primario}</div>
                    </div>
                    <div className="rounded-lg bg-white/60 p-3 border border-border">
                      <div className="text-xs text-muted-foreground mb-0.5">Rango Sugerido</div>
                      <div className="text-sm font-bold text-emerald-700">{lead.briefing_profesional.propuesta_sugerida.rango_precio_sugerido}</div>
                    </div>
                    <div className="rounded-lg bg-white/60 p-3 border border-border sm:col-span-2">
                      <div className="text-xs text-muted-foreground mb-1">Argumento ROI</div>
                      <div className="text-sm text-foreground">{lead.briefing_profesional.propuesta_sugerida.roi_argumento}</div>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          )}
          {/* Score breakdown */}
          {lead.score && (
            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="mb-4 text-sm font-semibold text-card-foreground">Score Breakdown</h2>
              <div className="flex flex-col gap-3">
                <ScoreBar label="Presupuesto" value={lead.score.presupuesto} max={30} />
                <ScoreBar label="Urgencia" value={lead.score.urgencia} max={25} />
                <ScoreBar label="Tamano de empresa" value={lead.score.tamano_empresa} max={20} />
                <ScoreBar label="Claridad del problema" value={lead.score.claridad_problema} max={15} />
                <ScoreBar label="Fit de industria" value={lead.score.industria_fit} max={10} />
              </div>
            </div>
          )}

          {/* Wizard responses */}
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="mb-4 text-sm font-semibold text-card-foreground">Respuestas del Wizard</h2>
            <div className="flex flex-col gap-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Industria: </span>
                  <span className="text-card-foreground">{getLabel(lead.industria, [...INDUSTRIES])}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Tamano: </span>
                  <span className="text-card-foreground">{getLabel(lead.tamano_empresa, COMPANY_SIZES)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Presupuesto: </span>
                  <span className="text-card-foreground">{getLabel(lead.presupuesto, BUDGET_RANGES)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Urgencia: </span>
                  <span className="text-card-foreground">{getLabel(lead.urgencia, URGENCY_OPTIONS)}</span>
                </div>
              </div>

              <div>
                <span className="text-muted-foreground">Dolores principales: </span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {lead.dolores_principales.map((d) => (
                    <span key={d} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-card-foreground">
                      {getLabel(d, PAIN_POINTS)}
                    </span>
                  ))}
                </div>
              </div>

              {Object.keys(lead.respuestas_branch).length > 0 && (
                <div>
                  <span className="text-muted-foreground">Respuestas adicionales:</span>
                  <div className="mt-1 flex flex-col gap-1.5">
                    {Object.entries(lead.respuestas_branch).map(([key, val]) => (
                      <div key={key} className="rounded bg-muted/30 px-2 py-1.5">
                        <span className="block text-[10px] font-medium text-muted-foreground">{getBranchFieldLabel(key)}</span>
                        <span className="text-xs text-card-foreground">{getBranchOptionLabel(key, val as string)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {lead.respuestas_ia.length > 0 && (
                <div>
                  <span className="text-muted-foreground">Respuestas del analisis:</span>
                  <div className="mt-1 flex flex-col gap-1">
                    {lead.respuestas_ia.map((a, i) => (
                      <div key={i} className="rounded bg-muted px-2 py-1 text-xs text-card-foreground">{a}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Website URL + Full Analysis */}
          {lead.url_sitio && (
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center gap-2 mb-3">
                <Globe className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-card-foreground">Sitio web</h2>
              </div>
              <a
                href={lead.url_sitio}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-primary underline underline-offset-2 hover:opacity-80 break-all"
              >
                {lead.url_sitio}
              </a>
              {(() => {
                const wa = lead.website_analisis as Record<string, unknown> | null
                if (!wa || Object.keys(wa).length === 0) return null
                const desc = wa.descripcion as string
                const resumen = wa.resumen_contenido as string
                const tieneBlog = wa.tiene_blog as boolean
                const tieneEcommerce = wa.tiene_ecommerce as boolean
                const tieneForm = wa.tiene_formulario_contacto as boolean
                const redes = wa.redes_sociales as string[] | undefined
                const keywords = wa.keywords_detectadas as string[] | undefined
                const ops = wa.oportunidades_mejora as string[] | undefined
                return (
                  <div className="mt-3 space-y-3 text-xs">
                    {desc && (
                      <div>
                        <span className="font-semibold text-muted-foreground">Descripción detectada:</span>
                        <p className="text-card-foreground mt-0.5">{desc}</p>
                      </div>
                    )}
                    {resumen && (
                      <div>
                        <span className="font-semibold text-muted-foreground">Resumen de contenido:</span>
                        <p className="text-card-foreground mt-0.5">{resumen}</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {tieneBlog !== undefined && (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tieneBlog ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-muted text-muted-foreground'}`}>
                          {tieneBlog ? '✓ Blog' : '✗ Blog'}
                        </span>
                      )}
                      {tieneEcommerce !== undefined && (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tieneEcommerce ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-muted text-muted-foreground'}`}>
                          {tieneEcommerce ? '✓ Tienda' : '✗ Tienda'}
                        </span>
                      )}
                      {tieneForm !== undefined && (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tieneForm ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-muted text-muted-foreground'}`}>
                          {tieneForm ? '✓ Contacto' : '✗ Contacto'}
                        </span>
                      )}
                    </div>
                    {redes && redes.length > 0 && (
                      <div>
                        <span className="font-semibold text-muted-foreground">Redes sociales:</span>
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {redes.map((r: string) => (
                            <span key={r} className="rounded bg-primary/5 px-2 py-0.5 text-card-foreground">{r}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {keywords && keywords.length > 0 && (
                      <div>
                        <span className="font-semibold text-muted-foreground">Keywords detectadas:</span>
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {keywords.map((k: string) => (
                            <span key={k} className="rounded bg-accent/5 px-2 py-0.5 text-card-foreground">{k}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {ops && ops.length > 0 && (
                      <div>
                        <span className="font-semibold text-amber-700">Oportunidades de mejora:</span>
                        <div className="flex flex-col gap-1 mt-0.5">
                          {ops.map((o: string, i: number) => (
                            <div key={i} className="rounded bg-amber-50 px-2 py-1 text-card-foreground border border-amber-100">{o}</div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>
          )}

          {/* Diagnosis */}
          {lead.diagnostico && (
            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="mb-2 text-sm font-semibold text-card-foreground">Diagnostico Generado</h2>
              <h3 className="text-base font-bold text-card-foreground">
                {(lead.diagnostico_ia as any)?.titulo_servicio ?? (lead.diagnostico as any)?.titulo_servicio ?? "Diagnóstico"}
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                {(lead.diagnostico_ia as any)?.diagnostico_texto ?? (lead.diagnostico as any)?.diagnostico_texto ?? (lead.diagnostico_ia as any)?.patron_negocio ?? ""}
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg bg-muted/50 p-3">
                  <div className="text-xs text-muted-foreground">ROI estimado</div>
                  <div className="mt-0.5 text-sm font-medium text-card-foreground">{(lead.diagnostico as any)?.roi_estimado ?? "—"}</div>
                </div>
                <div className="rounded-lg bg-muted/50 p-3">
                  <div className="text-xs text-muted-foreground">Precio sugerido</div>
                  <div className="mt-0.5 text-sm font-medium text-card-foreground">{(lead.diagnostico as any)?.precio_rango ?? "—"}</div>
                </div>
              </div>
            </div>
          )}

          {/* AI Diagnosis Extended */}
          {lead.diagnostico_ia && (
            <div className="rounded-xl border-2 border-primary/20 bg-card p-5">
              <div className="flex items-center gap-2 mb-4">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/10 text-primary text-xs">✦</span>
                <h2 className="text-sm font-semibold text-card-foreground">Diagnóstico IA Personalizado</h2>
              </div>

              {/* Patrón de negocio (nuevo) */}
              {(lead.diagnostico_ia as any).patron_negocio && (
                <div className="mb-4 rounded-lg border-l-4 border-l-accent bg-accent/[0.03] p-3">
                  <div className="flex items-center gap-1.5 mb-1">
                    <MagnifyingGlass className="h-3.5 w-3.5 text-accent" />
                    <span className="text-[10px] font-bold text-accent uppercase tracking-wider">Patrón de negocio</span>
                  </div>
                  <p className="text-sm text-card-foreground leading-relaxed">{(lead.diagnostico_ia as any).patron_negocio}</p>
                </div>
              )}

              {/* Riesgo principal (nuevo) */}
              {(lead.diagnostico_ia as any).riesgo_principal && (
                <div className="mb-4 rounded-lg border-l-4 border-l-rose-500 bg-rose-50/50 p-3">
                  <div className="flex items-center gap-1.5 mb-1">
                    <WarningCircle className="h-3.5 w-3.5 text-rose-500" />
                    <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider">Riesgo principal</span>
                  </div>
                  <p className="text-sm text-card-foreground leading-relaxed">{(lead.diagnostico_ia as any).riesgo_principal}</p>
                </div>
              )}

              {/* Cambio clave (nuevo) */}
              {(lead.diagnostico_ia as any).cambio_clave && (
                <div className="mb-4 rounded-lg border-l-4 border-l-primary bg-primary/[0.03] p-3">
                  <div className="flex items-center gap-1.5 mb-1">
                    <Compass className="h-3.5 w-3.5 text-primary" />
                    <span className="text-[10px] font-bold text-primary uppercase tracking-wider">Cambio clave recomendado</span>
                  </div>
                  <p className="text-sm text-card-foreground leading-relaxed">{(lead.diagnostico_ia as any).cambio_clave}</p>
                </div>
              )}

              {/* Plan 90 días (nuevo) */}
              {(lead.diagnostico_ia as any).plan_90_dias && (
                <div className="mb-4">
                  <div className="flex items-center gap-1.5 mb-2">
                    <CalendarBlank className="h-3.5 w-3.5 text-primary" />
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Plan 90 días</span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {(["mes_1", "mes_2", "mes_3"] as const).map((m, i) => {
                      const labels = ["Mes 1", "Mes 2", "Mes 3"]
                      const val = (lead.diagnostico_ia as any).plan_90_dias[m]
                      if (!val) return null
                      return (
                        <div key={m} className="rounded-lg bg-muted/50 border border-border p-3">
                          <span className="block text-[10px] font-semibold text-primary mb-1">{labels[i]}</span>
                          <p className="text-xs text-card-foreground leading-snug">{val}</p>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Diagnostico ejecutivo (legacy) */}
              {lead.diagnostico_ia.diagnostico_ejecutivo && (
                <div className="mb-4">
                  <div className="text-xs font-semibold text-muted-foreground mb-1">Diagnóstico ejecutivo</div>
                  <p className="text-sm text-card-foreground leading-relaxed">{lead.diagnostico_ia.diagnostico_ejecutivo}</p>
                </div>
              )}

              {/* Sugerencia de mejora (lo que vio el cliente) */}
              {lead.diagnostico_ia.sugerencia_mejora && (
                <div className="mb-4 rounded-lg border-2 border-primary/20 bg-primary/[0.03] p-3">
                  <div className="text-xs font-semibold text-muted-foreground mb-1 flex items-center gap-1.5">
                    <span className="text-primary">★</span> Sugerencia que vio el cliente
                  </div>
                  <p className="text-sm text-card-foreground leading-relaxed">{lead.diagnostico_ia.sugerencia_mejora}</p>
                </div>
              )}

              {/* Prioridades + Plan 30/60/90 */}
              <div className="grid gap-4 sm:grid-cols-2 mb-4">
                {lead.diagnostico_ia.prioridades_inmediatas && (
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground mb-2">Prioridades inmediatas</div>
                    <ol className="space-y-1.5 text-xs list-decimal list-inside">
                      {lead.diagnostico_ia.prioridades_inmediatas.map((p: string, i: number) => (
                        <li key={i} className="text-card-foreground">{p}</li>
                      ))}
                    </ol>
                  </div>
                )}
                {lead.diagnostico_ia.plan_30_60_90 && (
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground mb-2">Plan 30/60/90</div>
                    <div className="space-y-1.5">
                      {[
                        { label: "30d", text: lead.diagnostico_ia.plan_30_60_90.dia_30 },
                        { label: "60d", text: lead.diagnostico_ia.plan_30_60_90.dia_60 },
                        { label: "90d", text: lead.diagnostico_ia.plan_30_60_90.dia_90 },
                      ].map((item) => (
                        <div key={item.label} className="rounded bg-muted/50 px-2 py-1.5 text-xs text-card-foreground">
                          <span className="font-semibold text-primary">{item.label}:</span> {item.text}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Beneficios IA */}
              {lead.diagnostico_ia.beneficios && (
                <div className="mb-4">
                  <div className="text-xs font-semibold text-muted-foreground mb-2">Beneficios esperados</div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {lead.diagnostico_ia.beneficios.map((b: string, i: number) => (
                      <div key={i} className="flex items-start gap-1.5 text-xs text-card-foreground">
                        <span className="text-accent mt-0.5">✓</span> {b}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tiempo ahorro + Dato industria */}
              <div className="grid gap-2 sm:grid-cols-2 mb-4">
                {lead.diagnostico_ia.tiempo_ahorro && (
                  <div className="rounded-lg bg-accent/5 border border-accent/10 p-3">
                    <div className="text-xs text-muted-foreground">Tiempo estimado de ahorro</div>
                    <div className="mt-0.5 text-sm font-bold text-card-foreground">{lead.diagnostico_ia.tiempo_ahorro}</div>
                  </div>
                )}
                {lead.diagnostico_ia.dato_industria && (
                  <div className="rounded-lg bg-primary/5 border border-primary/10 p-3">
                    <div className="text-xs text-muted-foreground">Dato de industria</div>
                    <div className="mt-0.5 text-xs text-card-foreground leading-snug">{lead.diagnostico_ia.dato_industria}</div>
                  </div>
                )}
              </div>

              {/* Hallazgos web */}
              {lead.diagnostico_ia.hallazgos_web && (
                <div className="mb-4 rounded-lg border border-border p-3">
                  <div className="text-xs font-semibold text-muted-foreground mb-2">🌐 Análisis del sitio web</div>
                  <div className="space-y-2">
                    {lead.diagnostico_ia.hallazgos_web.fortalezas?.length > 0 && (
                      <div>
                        <span className="text-[10px] font-bold text-emerald-700">FORTALEZAS</span>
                        {lead.diagnostico_ia.hallazgos_web.fortalezas.map((f: string, i: number) => (
                          <div key={i} className="text-xs text-card-foreground ml-2">• {f}</div>
                        ))}
                      </div>
                    )}
                    {lead.diagnostico_ia.hallazgos_web.brechas_criticas?.length > 0 && (
                      <div>
                        <span className="text-[10px] font-bold text-amber-700">BRECHAS</span>
                        {lead.diagnostico_ia.hallazgos_web.brechas_criticas.map((b: string, i: number) => (
                          <div key={i} className="text-xs text-card-foreground ml-2">• {b}</div>
                        ))}
                      </div>
                    )}
                    {lead.diagnostico_ia.hallazgos_web.recomendaciones_tecnicas?.length > 0 && (
                      <div>
                        <span className="text-[10px] font-bold text-primary">RECOMENDACIONES</span>
                        {lead.diagnostico_ia.hallazgos_web.recomendaciones_tecnicas.map((r: string, i: number) => (
                          <div key={i} className="text-xs text-card-foreground ml-2">{i + 1}. {r}</div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Validación de Valente: la conciliación interno vs externo. Desde
              el 22 nov 2026 su resultado publicado ES el diagnóstico visible;
              en modo manual, aquí vive el botón de aprobar. */}
          {lead.validaciones && lead.validaciones.length > 0 && (
            <ValidacionValente leadId={leadId} validacion={lead.validaciones[0]} />
          )}

          {/* Plan de Desarrollo (para el admin/agencia) */}
          {lead.plan_desarrollo && (
            <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/40 p-5">
              <div className="flex items-center gap-2 mb-4">
                <ListChecks className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-semibold text-card-foreground">Plan de Desarrollo</h2>
                <span className="ml-auto text-[10px] text-emerald-600 font-medium bg-emerald-100 px-2 py-0.5 rounded-full">Admin view</span>
              </div>

              {/* Diagnóstico técnico */}
              {lead.plan_desarrollo.diagnostico_tecnico && (
                <div className="mb-4">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Diagnóstico técnico</span>
                  <p className="mt-1 text-sm text-card-foreground leading-relaxed">{lead.plan_desarrollo.diagnostico_tecnico}</p>
                </div>
              )}

              {/* Soluciones recomendadas */}
              {lead.plan_desarrollo.soluciones_recomendadas?.length > 0 && (
                <div className="mb-4">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Soluciones recomendadas</span>
                  <div className="mt-2 space-y-2">
                    {lead.plan_desarrollo.soluciones_recomendadas.map((sol, i) => (
                      <div key={i} className="rounded-lg bg-white border border-emerald-100 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-card-foreground">{sol.problema}</span>
                          <div className="flex shrink-0 gap-1">
                            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                              sol.prioridad === "alta" ? "bg-rose-100 text-rose-700" :
                              sol.prioridad === "media" ? "bg-amber-100 text-amber-700" :
                              "bg-sky-100 text-sky-700"
                            }`}>{sol.prioridad}</span>
                            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                              sol.complejidad === "alta" ? "bg-rose-100 text-rose-700" :
                              sol.complejidad === "media" ? "bg-amber-100 text-amber-700" :
                              "bg-emerald-100 text-emerald-700"
                            }`}>{sol.complejidad}</span>
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{sol.solucion}</p>
                        {sol.herramientas_sugeridas?.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {sol.herramientas_sugeridas.map((h: string) => (
                              <span key={h} className="text-[10px] bg-primary/5 text-primary px-1.5 py-0.5 rounded">{h}</span>
                            ))}
                          </div>
                        )}
                        {sol.tiempo_estimado && (
                          <div className="mt-1 text-[10px] text-muted-foreground">
                            <Clock className="inline-block h-3 w-3 mr-0.5" />
                            {sol.tiempo_estimado}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Roadmap implementación */}
              {lead.plan_desarrollo.roadmap_implementacion && (
                <div className="mb-4">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Roadmap</span>
                  <div className="mt-2 grid gap-2">
                    {(Object.entries(lead.plan_desarrollo.roadmap_implementacion) as [string, string][]).map(([fase, desc]) => (
                      <div key={fase} className="rounded-lg bg-white border border-border p-3">
                        <span className="block text-[10px] font-semibold text-primary mb-0.5">{fase.replace("_", " ").toUpperCase()}</span>
                        <p className="text-xs text-card-foreground leading-snug">{desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Observaciones sitio web */}
              {lead.plan_desarrollo.observaciones_sitio_web && (
                <div className="mb-4 rounded-lg bg-white border border-border p-3">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Sitio web</span>
                  <p className="mt-0.5 text-xs text-card-foreground leading-snug">{lead.plan_desarrollo.observaciones_sitio_web}</p>
                </div>
              )}

              {/* Plan seguimiento */}
              {lead.plan_desarrollo.plan_seguimiento && (
                <div className="rounded-lg bg-white border border-primary/20 p-3">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Seguimiento</span>
                  <p className="mt-0.5 text-xs text-card-foreground leading-snug">{lead.plan_desarrollo.plan_seguimiento}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right column - actions */}
        <div className="flex flex-col gap-4">
          {/* Pipeline stage */}
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold text-card-foreground">Seguimiento comercial</h2>
            {lead.contacto_comercial && <p className="mb-2 text-sm">{ETAPAS[lead.contacto_comercial.etapa as keyof typeof ETAPAS]} · {lead.contacto_comercial.siguiente_accion || "Sin acción pendiente"}</p>}
            <Link className="mb-3 block text-sm text-primary underline" href={`/admin/contactos?buscar=${encodeURIComponent(lead.nombre)}`}>Abrir contactos y seguimiento</Link>
            <p className="mb-3 text-xs text-muted-foreground">Confirma reservas y registra el historial en Contactos y seguimiento.</p>
            <div className="flex flex-col gap-1.5">
              {PIPELINE_STAGES.map((stage) => (
                <button
                  key={stage.value}
                  disabled={Boolean(lead.contacto_comercial) || stage.value === "llamada_agendada"}
                  onClick={() => handlePipelineChange(stage.value)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors",
                    lead.estado_pipeline === stage.value
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  )}
                >
                  <span className={cn(
                    "inline-block h-2 w-2 rounded-full",
                    lead.estado_pipeline === stage.value ? "bg-primary-foreground" : stage.color.split(" ")[0]
                  )} />
                  {stage.label}
                </button>
              ))}
            </div>
          </div>

          {/* Enlace de reunión */}
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold text-card-foreground flex items-center gap-2">
              <VideoCamera className="h-4 w-4" />
              Reunión
            </h2>

            {lead.enlace_reunion ? (
              <div className="space-y-2">
                <div className="rounded-lg bg-accent/10 border border-accent/20 p-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                    <PaperPlaneTilt className="h-3 w-3" />
                    {lead.reunion_notificado_at
                      ? `Enviado el ${new Date(lead.reunion_notificado_at).toLocaleDateString("es-MX")}`
                      : "No notificado aún"}
                  </div>
                  <a
                    href={lead.enlace_reunion}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-primary hover:underline break-all"
                  >
                    {lead.enlace_reunion}
                  </a>
                </div>
                <MeetingLinkForm leadId={leadId} currentLink={lead.enlace_reunion} />
                {lead.llamada_confirmada_at && (
                  <p className="text-[10px] text-muted-foreground">
                    Agendada: {new Date(lead.llamada_confirmada_at).toLocaleDateString("es-MX", { dateStyle: "long" })}
                  </p>
                )}
              </div>
            ) : (
              <MeetingLinkForm leadId={leadId} currentLink="" />
            )}
          </div>

          {/* Servicios recomendados */}
          <LeadServices leadId={leadId} industry={lead.industria} />

          {/* Quick actions */}
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold text-card-foreground">Acciones rápidas</h2>
            <div className="flex flex-col gap-2">
              <WhatsAppButton
                leadId={leadId}
                telefono={lead.telefono}
                pidioSeguimientoAt={lead.consentimiento_seguimiento_at}
                pidioLlamadaAt={lead.llamada_solicitada_at}
              />
              <button
                onClick={handleGenerateDevPlan}
                disabled={generatingDevPlan}
                className="rounded-lg bg-emerald-50 px-3 py-2 text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
              >
                {generatingDevPlan ? "Generando..." : "Generar Plan de Desarrollo"}
              </button>
              <button
                onClick={() => handlePipelineChange("cerrado")}
                className="rounded-lg bg-emerald-50 px-3 py-2 text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                Marcar como cerrado
              </button>
              <button
                onClick={() => handlePipelineChange("archivado")}
                className="rounded-lg bg-zinc-50 px-3 py-2 text-left text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
              >
                Archivar lead
              </button>
            </div>
          </div>

          {/* Dates */}
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold text-card-foreground">Fechas</h2>
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Calendar className="h-3.5 w-3.5" />
                Creado: {new Date(lead.created_at).toLocaleDateString("es-MX")}
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Calendar className="h-3.5 w-3.5" />
                Ultima actividad: {new Date(lead.ultima_actividad_at).toLocaleDateString("es-MX")}
              </div>
              {lead.llamada_confirmada_at && (
                <div className="flex items-center gap-2 text-accent">
                  <Calendar className="h-3.5 w-3.5" />
                  Llamada: {new Date(lead.llamada_confirmada_at).toLocaleDateString("es-MX")}
                </div>
              )}
            </div>
          </div>

          {/* Notes */}
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold text-card-foreground">Notas</h2>
            <textarea
              rows={4}
              value={displayNotes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Agrega notas sobre este lead..."
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              onClick={handleSaveNotes}
              disabled={saving}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <FloppyDisk className="h-3 w-3" />
              {saving ? "Guardando..." : "Guardar notas"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const ESTADO_VALIDACION: Record<string, { label: string; cls: string }> = {
  pendiente: { label: "Pendiente de envío", cls: "bg-muted text-muted-foreground" },
  enviada: { label: "Esperando a Valente", cls: "bg-blue-100 text-blue-800" },
  en_espera: { label: "Valente en espera", cls: "bg-amber-100 text-amber-800" },
  recibida: { label: "Esperando tu aprobación", cls: "bg-amber-100 text-amber-800" },
  publicada: { label: "Publicada — es lo que ve el negocio", cls: "bg-emerald-100 text-emerald-800" },
  rechazada: { label: "Rechazada", cls: "bg-rose-100 text-rose-800" },
  fallida: { label: "El envío falló", cls: "bg-rose-100 text-rose-800" },
}

/** La validación más reciente del lead, con el botón de aprobar en modo manual. */
function ValidacionValente({ leadId, validacion }: { leadId: string; validacion: NonNullable<Lead["validaciones"]>[number] }) {
  const [trabajando, setTrabajando] = useState(false)
  const estado = ESTADO_VALIDACION[validacion.estado] ?? { label: validacion.estado, cls: "bg-muted text-muted-foreground" }
  const componentes = validacion.resultado?.componentes ?? []
  const porAtender = componentes.filter((c) => !["sano", "no_observado", "descartado"].includes(c.estado))

  async function decidir(accion: "publicar" | "rechazar") {
    setTrabajando(true)
    try {
      const r = await fetch(`/api/leads/${leadId}/validacion`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ validacionId: validacion.id, accion }),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error ?? "No se pudo")
      toast.success(accion === "publicar" ? "Publicada: ya es lo que ve el negocio." : "Rechazada; no se publica.")
      mutate(`/api/leads/${leadId}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo aplicar la decisión.")
    } finally {
      setTrabajando(false)
    }
  }

  return (
    <div className="rounded-xl border-2 border-violet-200 bg-violet-50/40 p-5">
      <div className="mb-3 flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-violet-600" />
        <h2 className="text-sm font-semibold text-card-foreground">Validación de Valente</h2>
        <span className={cn("ml-auto rounded-full px-2 py-0.5 text-[10px] font-medium", estado.cls)}>{estado.label}</span>
      </div>

      <div className="space-y-1 text-xs text-muted-foreground">
        {validacion.enviado_at && <p>Enviada: {new Date(validacion.enviado_at).toLocaleString("es-MX")}</p>}
        {validacion.recibido_at && <p>Resultado: {new Date(validacion.recibido_at).toLocaleString("es-MX")}{validacion.duracion_s ? ` (declaró ${validacion.duracion_s}s)` : ""}</p>}
        {validacion.publicado_at && <p>Publicada: {new Date(validacion.publicado_at).toLocaleString("es-MX")}{validacion.revision_comentario ? ` — ${validacion.revision_comentario}` : ""}</p>}
        {validacion.resultado?.veredicto && <p>Veredicto: <b className="text-foreground">{validacion.resultado.veredicto}</b></p>}
        {validacion.resultado?.motivoEspera && <p className="text-amber-700">{validacion.resultado.motivoEspera}</p>}
        {validacion.errores.length > 0 && <p className="text-rose-700">{validacion.errores.join("; ")}</p>}
      </div>

      {componentes.length > 0 && (
        <div className="mt-3 text-xs text-muted-foreground">
          <p>
            {componentes.length} componentes · <b className="text-amber-700">{porAtender.length} por atender</b>
          </p>
          {porAtender.length > 0 && (
            <ul className="mt-1 list-inside list-disc">
              {porAtender.slice(0, 5).map((c) => (
                <li key={c.componente}>
                  <span className="text-foreground">{c.componente}</span> — {c.estado}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {validacion.estado === "recibida" && (
        <div className="mt-4 flex gap-2">
          <button
            onClick={() => decidir("publicar")}
            disabled={trabajando}
            className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
          >
            Aprobar y publicar
          </button>
          <button
            onClick={() => decidir("rechazar")}
            disabled={trabajando}
            className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-muted disabled:opacity-50"
          >
            Rechazar
          </button>
        </div>
      )}
    </div>
  )
}
