"use client"

import { Binoculars, XCircle, WarningCircle, CheckCircle, MapPin, Storefront } from "@phosphor-icons/react"
import type { PresenciaResumen } from "@/lib/diagnostico/schemas"
import { EJE_LABEL } from "@/lib/presencia/veredicto"
import { campanaLabel, esVisitaEnPersona, fechaVisitaLarga } from "@/lib/presencia/visita"
import { cn } from "@/lib/utils"

const TONO = {
  bad: { Icon: XCircle, className: "text-rose-500" },
  mid: { Icon: WarningCircle, className: "text-amber-500" },
  good: { Icon: CheckCircle, className: "text-emerald-500" },
} as const

const BORDE: Record<PresenciaResumen["key"], string> = {
  invisible: "border-l-rose-500",
  dificil: "border-l-amber-500",
  pero: "border-l-amber-500",
  bien: "border-l-emerald-500",
  sin_datos: "border-l-border",
}

function barColor(pct: number) {
  if (pct < 40) return "bg-rose-500"
  if (pct < 70) return "bg-amber-500"
  return "bg-emerald-500"
}

/**
 * "Cómo te ve un cliente nuevo": la misma lectura que Brújula hizo a mano en
 * la expo (visita.html), ahora calculada desde Google Maps y el sitio. Si el
 * negocio sí fue visitado (`presencia.visita`), lo que se muestra es esa
 * tarjeta, con sus notas en concreto.
 */
export function PresenciaExterior({ presencia }: { presencia: PresenciaResumen }) {
  if (presencia.key === "sin_datos") return null
  const visita = presencia.visita
  const enPersona = !!visita && esVisitaEnPersona(visita.campana)
  const malos = presencia.hallazgos.filter((h) => h.tono !== "good")
  // Lo que está bien se muestra, pero acotado: el valor está en lo que falla.
  const buenos = presencia.hallazgos.filter((h) => h.tono === "good").slice(0, 6)
  const ejes = (Object.keys(EJE_LABEL) as (keyof typeof EJE_LABEL)[]).filter((k) => presencia.ejes[k] !== null)

  return (
    <div className={cn("glass-card rounded-2xl overflow-hidden border-l-4", BORDE[presencia.key])}>
      <div className="p-6 sm:p-8">
        <div className="flex items-center gap-2 mb-4">
          {enPersona ? <Storefront className="h-5 w-5 text-primary" /> : <Binoculars className="h-5 w-5 text-primary" />}
          <span className="text-xs font-bold text-primary uppercase tracking-wider">
            {enPersona ? "Lo que vimos antes de conocerte" : "Cómo te ve un cliente nuevo"}
          </span>
        </div>

        <h3 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">{presencia.titulo}</h3>
        <p className="mt-2 text-sm sm:text-base text-foreground/90 leading-relaxed">{presencia.frase}</p>
        {visita && enPersona && (
          <p className="mt-2 text-xs text-muted-foreground">
            Esto lo revisamos a mano el {fechaVisitaLarga(visita.fecha)} en {campanaLabel(visita.campana)}
            {visita.stand ? ` (stand ${visita.stand})` : ""}, como lo haría un cliente que no te conoce. Es la misma tarjeta que te entregamos.
          </p>
        )}
        {visita && !enPersona && (
          <p className="mt-2 text-xs text-muted-foreground">
            Esto lo revisamos el {fechaVisitaLarga(visita.fecha)} en Google, Maps, tu sitio y tus redes, como lo haría un cliente que no te conoce.
          </p>
        )}
        {!visita && presencia.ejes.enc === null && (
          <p className="mt-2 text-xs text-muted-foreground">
            Esta lectura es de tu sitio web.
          </p>
        )}
        {!visita && presencia.ejes.enc !== null && (presencia.nombre_negocio || presencia.ciudad) && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="h-3.5 w-3.5" />
            Buscamos «{presencia.nombre_negocio}» en {presencia.ciudad} como lo haría alguien que no te conoce.
            {presencia.maps_url && (
              <>
                {" "}
                <a href={presencia.maps_url} target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">
                  Ver ficha
                </a>
              </>
            )}
          </p>
        )}

        {/* Ejes: sólo los que se pudieron verificar (sin Google no hay "¿Te encuentran?") */}
        <div className={cn("mt-5 grid gap-3", ejes.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
          {ejes.map((k) => {
            const pct = presencia.ejes[k]
            return (
              <div key={k} className="rounded-xl border border-border bg-white/60 px-4 py-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold text-foreground">{EJE_LABEL[k]}</span>
                  <span className="text-sm font-bold text-foreground">{pct === null ? "—" : `${pct}%`}</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                  {pct !== null && <div className={cn("h-full rounded-full", barColor(pct))} style={{ width: `${Math.max(4, pct)}%` }} />}
                </div>
              </div>
            )
          })}
        </div>

        {/* Hallazgos */}
        {malos.length > 0 && (
          <ul className="mt-5 space-y-2.5">
            {malos.map((h) => {
              const { Icon, className } = TONO[h.tono]
              return (
                <li key={h.id} className="flex items-start gap-2.5">
                  <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", className)} weight="fill" />
                  <p className="text-sm sm:text-base text-foreground leading-relaxed">{h.texto}</p>
                </li>
              )
            })}
          </ul>
        )}
        {buenos.length > 0 && (
          <ul className={cn("space-y-2", malos.length ? "mt-3" : "mt-5")}>
            {buenos.map((h) => {
              const { Icon, className } = TONO[h.tono]
              return (
                <li key={h.id} className="flex items-start gap-2.5">
                  <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", className)} weight="fill" />
                  <p className="text-sm text-muted-foreground leading-relaxed">{h.texto}</p>
                </li>
              )
            })}
          </ul>
        )}

        {visita?.evidencia && (
          <div className="mt-5 rounded-xl bg-white/60 border border-border px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">En concreto</p>
            <p className="mt-1 text-sm text-foreground leading-relaxed">{visita.evidencia}</p>
          </div>
        )}

        {presencia.no && (
          <div className="mt-5 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Todavía no</p>
            <p className="mt-1 text-sm text-foreground leading-relaxed">{presencia.no}</p>
          </div>
        )}
      </div>
    </div>
  )
}
