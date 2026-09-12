"use client"

import { useState } from "react"
import {
  ChatCircleText,
  CheckCircle,
  Compass,
  EyeSlash,
  MagnifyingGlass,
  Prohibit,
  Target,
  ThumbsDown,
  ThumbsUp,
  Warning,
} from "@phosphor-icons/react"
import { getCapabilityDefinition } from "@/lib/diagnostico/capabilities-catalog"
import type { DiagnosticoDisplay } from "@/lib/diagnostico/compat"
import { HORIZONTE_LABEL, horizonteDe, type Horizonte } from "@/lib/diagnostico/horizonte"
import { cn } from "@/lib/utils"
import { PresenciaExterior } from "./presencia-exterior"

/**
 * Acepta tanto el resultado fresco del pipeline como un `diagnostico_v2`
 * histórico ya normalizado por `parseDiagnosticoForDisplay`.
 */
export type CompatibleDiagnosticoResult = DiagnosticoDisplay

interface V2DiagnosisSummaryProps {
  diagnostico: CompatibleDiagnosticoResult
  isLoading?: boolean
  leadId?: string | null
  showFeedback?: boolean
}

const HORIZONTE: Record<Horizonte, string> = {
  primero: "bg-primary text-white",
  despues: "bg-primary/10 text-primary",
  luego: "bg-muted text-muted-foreground",
}

/**
 * Los diagnósticos anteriores al 2026-09-10 guardaron códigos en la etiqueta
 * ("Desafíos declarados: procesos_manuales"); aquí al menos se leen como palabras.
 */
function legible(label: string): string {
  return label.replace(/\b[a-z0-9]+(?:_[a-z0-9]+)+\b/g, (code) => code.replaceAll("_", " "))
}

function unicos(items: string[]): string[] {
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))]
}

/** Encabezado de bloque: icono + etiqueta corta, igual que en la tarjeta de presencia. */
function Etiqueta({ Icon, className, children }: { Icon: typeof Warning; className: string; children: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <Icon className={cn("h-5 w-5", className)} weight="fill" />
      <span className={cn("text-xs font-bold uppercase tracking-wider", className)}>{children}</span>
    </div>
  )
}

/**
 * El resultado tal como lo lee el dueño, en cuatro partes: lo que vimos, por
 * qué le pasa, qué hacer (con su "todavía no") y lo que no pudimos ver. Es la
 * misma anatomía que enseña la landing en "Lo que recibes"; lo que no se
 * muestra aquí (nivel de madurez, severidad, confianza) sigue existiendo en
 * `diagnostico_v2` para el admin y el correo, pero no es lenguaje de Brújula.
 */
export function V2DiagnosisSummary({ diagnostico, isLoading = false, leadId, showFeedback = true }: V2DiagnosisSummaryProps) {
  const [feedback, setFeedback] = useState<"positivo" | "negativo" | null>(null)

  async function enviarFeedback(valor: "positivo" | "negativo") {
    if (!leadId || feedback) return
    setFeedback(valor)
    fetch(`/api/leads/${leadId}/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ evento: "feedback_diagnostico", valor }),
    }).catch(() => {})
  }

  if (isLoading) {
    return (
      <section className="glass-card rounded-2xl overflow-hidden">
        <div className="p-6 sm:p-8 space-y-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-3">
              <div className="h-4 w-24 animate-pulse rounded bg-muted/50" />
              <div className="h-16 w-full animate-pulse rounded-xl bg-muted/50" />
            </div>
          ))}
        </div>
      </section>
    )
  }

  const { redaccion, findings, recommendations, websiteContext, presencia, evidence } = diagnostico

  const evidenciaDe = (ids: string[]) =>
    ids.map((id) => evidence.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item))

  // "Todavía no" sale del catálogo vigente (mismo id), no del texto guardado,
  // para que los diagnósticos viejos también hablen así. Las métricas del
  // catálogo no se muestran: se emparejan por capacidad, no por paso del plan,
  // y al lado del plan se notaba que no hablaban de lo mismo.
  const todaviaNo = unicos(
    recommendations.flatMap((r) => getCapabilityDefinition(r.capabilityIds[0])?.notRecommendedYet ?? r.notRecommendedYet),
  ).slice(0, 2)

  // Lo que no pudimos ver: lo que a cada hallazgo le faltó, lo que no cuadra
  // y el sitio que no analizamos. Si no hay nada, el bloque no aparece.
  const faltante = unicos(findings.flatMap((f) => f.missingInformation))
  const contradicciones = unicos(findings.flatMap((f) => f.contradictions))
  const sinSitio = websiteContext && websiteContext.status !== "analyzed" ? websiteContext.message : null

  return (
    <section className="space-y-5">
      {/* En corto */}
      <div className="glass-card rounded-2xl overflow-hidden border-l-4 border-l-accent">
        <div className="p-6 sm:p-8">
          <Etiqueta Icon={ChatCircleText} className="text-accent">
            En corto
          </Etiqueta>
          <p className="text-base sm:text-lg text-foreground leading-relaxed font-medium">{redaccion.resumen}</p>
        </div>
      </div>

      {/* Cómo te ve un cliente nuevo: Google y el sitio */}
      {presencia && <PresenciaExterior presencia={presencia} />}

      {/* 1 · Lo que vimos */}
      <div className="glass-card rounded-2xl overflow-hidden border-l-4 border-l-rose-500">
        <div className="p-6 sm:p-8">
          <Etiqueta Icon={Warning} className="text-rose-600">
            Lo que vimos
          </Etiqueta>
          <ol className="space-y-5">
            {findings.length > 0
              ? findings.map((finding, i) => {
                  const fuentes = evidenciaDe(finding.evidenceIds)
                  return (
                    <li key={finding.id} className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-xs font-bold text-rose-700">
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-semibold text-foreground leading-snug">{finding.title}</h3>
                        <p className="mt-1 text-sm text-foreground/90 leading-relaxed">{finding.summary}</p>
                        {fuentes.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {fuentes.map((item) => {
                              const observado = item.reliability === "observed"
                              const Fuente = observado ? MagnifyingGlass : ChatCircleText
                              return (
                                <li key={item.id} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                                  <Fuente className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                  <span>{legible(item.label)}</span>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </div>
                    </li>
                  )
                })
              : redaccion.sintomasPrincipales.map((sintoma, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-xs font-bold text-rose-700">
                      {i + 1}
                    </span>
                    <p className="text-sm sm:text-base text-foreground leading-relaxed">{sintoma}</p>
                  </li>
                ))}
          </ol>
        </div>
      </div>

      {/* 2 · Por qué te pasa: mismos números que arriba, lo que cada cosa le cuesta hoy */}
      {findings.length > 0 && (
        <div className="glass-card rounded-2xl overflow-hidden border-l-4 border-l-amber-500">
          <div className="p-6 sm:p-8">
            <Etiqueta Icon={Compass} className="text-amber-700">
              Por qué te pasa
            </Etiqueta>
            <ol className="space-y-3">
              {findings.map((finding, i) => (
                <li key={finding.id} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">
                    {i + 1}
                  </span>
                  <p className="text-sm sm:text-base text-foreground leading-relaxed">{finding.businessImpact}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* 3 · Qué hacer */}
      <div className="glass-card rounded-2xl overflow-hidden border-l-4 border-l-primary">
        <div className="p-6 sm:p-8">
          <Etiqueta Icon={Target} className="text-primary">
            Qué hacer
          </Etiqueta>
          <ol className="space-y-4">
            {redaccion.planDeAccion.map((paso, i) => {
              const h = horizonteDe(paso.urgencia, i)
              return (
                <li key={i} className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
                  <span
                    className={cn(
                      "w-fit shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider sm:mt-0.5 sm:w-[6.5rem] sm:text-center",
                      HORIZONTE[h],
                    )}
                  >
                    {HORIZONTE_LABEL[h]}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-semibold text-foreground leading-snug">{paso.paso}</h3>
                    <p className="mt-1 text-sm text-foreground/90 leading-relaxed">{paso.descripcion}</p>
                    {paso.medida && (
                      <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground leading-relaxed">
                        <CheckCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" weight="fill" />
                        <span>
                          <span className="font-semibold text-foreground/80">Cómo sabrás si funcionó:</span> {paso.medida}
                        </span>
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
            {todaviaNo.length > 0 && (
              <li className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-start sm:gap-3">
                <span className="flex w-fit shrink-0 items-center justify-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground sm:mt-0.5 sm:w-[6.5rem]">
                  <Prohibit className="h-3 w-3" weight="bold" />
                  Todavía no
                </span>
                <ul className="min-w-0 space-y-1">
                  {todaviaNo.map((texto) => (
                    <li key={texto} className="text-sm text-muted-foreground leading-relaxed">
                      {texto}
                    </li>
                  ))}
                </ul>
              </li>
            )}
          </ol>
        </div>
      </div>

      {/* 4 · Lo que no pudimos ver */}
      {(faltante.length > 0 || contradicciones.length > 0 || sinSitio) && (
        <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-6 sm:p-8">
          <Etiqueta Icon={EyeSlash} className="text-muted-foreground">
            Lo que no pudimos ver
          </Etiqueta>
          <ul className="space-y-2 text-sm text-foreground leading-relaxed">
            {sinSitio && <li>{sinSitio}</li>}
            {faltante.map((texto) => (
              <li key={texto}>{texto}</li>
            ))}
            {contradicciones.map((texto) => (
              <li key={texto}>
                <span className="font-semibold">No nos cuadra:</span> {texto}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            No fabricamos certeza para que suene mejor. Lo de arriba lo afirmamos con lo que sí vimos.
          </p>
        </div>
      )}

      {/* Feedback */}
      {showFeedback && leadId && (
        <div className="flex items-center gap-3 px-6 pb-6 sm:px-8">
          {feedback ? (
            <p className="text-sm text-muted-foreground">Gracias. Nos sirve para afinar la lectura.</p>
          ) : (
            <>
              <span className="text-sm text-muted-foreground">¿Te sirvió este diagnóstico?</span>
              <button onClick={() => enviarFeedback("positivo")} className="rounded-full p-2 hover:bg-muted/50 transition-colors" aria-label="Sí me sirvió">
                <ThumbsUp className="h-5 w-5" />
              </button>
              <button onClick={() => enviarFeedback("negativo")} className="rounded-full p-2 hover:bg-muted/50 transition-colors" aria-label="No me sirvió">
                <ThumbsDown className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
