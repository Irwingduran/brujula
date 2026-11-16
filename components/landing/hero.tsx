import type { CSSProperties } from "react"
import { ArrowRight, Check, Compass } from "@phosphor-icons/react/dist/ssr"
import { COMO_FUNCIONA, DIAGNOSTIC_PATH, HERO, RECIBES } from "@/lib/landing-content"
import { BotonPrincipal } from "./boton-principal"
import { EjeHero } from "./eje-hero"
import { InstrumentoHero } from "./instrumento-hero"

/** Retardo como variable CSS para `.hero-entra` / `.hero-subraya`. */
function d(segundos: number): CSSProperties {
  return { "--d": `${segundos}s` } as CSSProperties
}

/**
 * Primera pantalla. El titular **es** el instrumento: la promesa viene partida
 * en sus dos mitades —lo que va primero y lo que todavía no— y entre ellas
 * pasa el eje de la brújula, con la aguja asentándose en el norte. De todo lo
 * que podrías hacer, esto es lo que apunta. Reglas en
 * design-system/brujula/pages/landing.md. Contiene el único `h1`.
 *
 * La mitad de abajo va en contorno y no en relleno: se lee igual de grande,
 * pero pesa menos, que es exactamente lo que significa "todavía no".
 *
 * La entrada es CSS (etiqueta → mitad de arriba → eje → mitad de abajo → texto
 * y botones → instrumento), para que se pinte sin esperar a JavaScript; "qué
 * arreglar primero" se subraya al final, como se marca una prioridad.
 *
 * Desde `lg` la sección ocupa una pantalla descontando el encabezado de 4rem
 * (`svh`, para que la barra del navegador móvil no la haga saltar).
 */
export function Hero() {
  return (
    <section className="relative px-5 pb-16 pt-10 sm:px-6 lg:flex lg:min-h-[calc(100svh-4rem)] lg:flex-col lg:justify-center lg:py-10">
      {/* Dos columnas desde lg: la promesa a la izquierda y el instrumento a la
          derecha, visible sin bajar. Antes el demo empezaba fuera de pantalla. */}
      <div className="mx-auto grid w-full max-w-6xl items-start gap-10 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-14 xl:gap-20">
        <div className="min-w-0">
        <p
          className="hero-entra inline-flex items-center gap-2 rounded-full border border-violet-200 bg-white/80 py-1 pl-1 pr-3 text-xs font-semibold text-violet-700 backdrop-blur-sm"
          style={d(0)}
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-700 text-white">
            <Compass className="h-3.5 w-3.5" weight="fill" aria-hidden="true" />
          </span>
          {HERO.badge}
        </p>

        <h1 className="mt-6 text-[clamp(2.05rem,8.6vw,2.5rem)] font-bold leading-[1.02] tracking-[-0.045em] sm:text-[3.25rem] lg:text-[clamp(2.7rem,3.5vw,3.7rem)]">
          <span className="hero-entra block text-gray-950" style={d(0.06)}>
            {HERO.headline.prefix}{" "}
            <span className="hero-subraya text-violet-700" style={d(0.9)}>
              {HERO.headline.highlight}
            </span>
          </span>

          <span className="hero-entra block" style={d(0.18)}>
            <EjeHero />
          </span>

          {/* Contorno, no relleno: ocupa lo mismo y pesa menos. */}
          <span className="hero-entra hero-contorno block" style={d(0.26)}>
            {HERO.headline.suffix}
          </span>
        </h1>

        <div className="hero-entra mt-7" style={d(0.36)}>
          <p className="text-pretty text-lg leading-relaxed text-gray-600 sm:text-xl">{HERO.subtitle}</p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <BotonPrincipal href={DIAGNOSTIC_PATH}>
              {HERO.primaryCta}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </BotonPrincipal>
            <BotonPrincipal href={`#${RECIBES.id}`} variante="secundario">
              {HERO.secondaryCta}
            </BotonPrincipal>
          </div>

          <ul className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-gray-600">
            {COMO_FUNCIONA.gratis.map((garantia) => (
              <li key={garantia} className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-violet-700" weight="bold" aria-hidden="true" />
                {garantia}
              </li>
            ))}
          </ul>

          {/* La mecánica, aquí y no sólo a media página: es lo que contesta
              "¿qué es esto?" antes de que la persona decida bajar. Los tiempos
              y los títulos son los mismos de "Cómo funciona", sin reescribir. */}
          <div className="mt-7 border-t border-gray-200/80 pt-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">{HERO.pasosLabel}</p>
            <ol className="mt-4 grid gap-4 sm:grid-cols-3">
              {COMO_FUNCIONA.pasos.map((paso, i) => (
                <li key={paso.id} className="flex gap-3 sm:block">
                  <span
                    aria-hidden="true"
                    className="font-mono text-xs tabular-nums text-violet-700 sm:block"
                  >
                    {i + 1}
                  </span>
                  <span className="block sm:mt-1.5">
                    <span className="block text-sm font-semibold leading-snug text-gray-900">{paso.titulo}</span>
                    <span className="mt-0.5 block text-sm text-gray-500">{paso.tiempo}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        </div>

        <div className="hero-entra min-w-0 lg:mt-2" style={d(0.46)}>
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">
            <Compass className="h-4 w-4" weight="fill" aria-hidden="true" />
            {HERO.instrumentoLabel}
          </p>
          <InstrumentoHero />
        </div>
      </div>
    </section>
  )
}
