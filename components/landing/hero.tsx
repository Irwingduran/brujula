import type { CSSProperties } from "react"
import { ArrowRight, Compass } from "@phosphor-icons/react/dist/ssr"
import { DIAGNOSTIC_PATH, HERO, RECIBES } from "@/lib/landing-content"
import { BotonPrincipal } from "./boton-principal"
import { InstrumentoHero } from "./instrumento-hero"

/** Retardo como variable CSS para `.hero-entra` / `.hero-subraya`. */
function d(segundos: number): CSSProperties {
  return { "--d": `${segundos}s` } as CSSProperties
}

/**
 * Primera pantalla. Composición editorial: el título va a todo lo ancho en
 * dos renglones (la promesa completa de un vistazo), el texto y los botones
 * debajo, y abajo el instrumento: una demo donde eliges qué te pasa y la
 * brújula te da el rumbo y el plan. Reglas en
 * design-system/brujula/pages/landing.md. Contiene el único `h1`.
 *
 * La entrada es CSS (etiqueta → título → texto y botones → instrumento),
 * para que se pinte sin esperar a JavaScript; "qué arreglar primero" se
 * subraya después, como se marca una prioridad.
 *
 * Desde `lg` la sección ocupa una pantalla descontando el encabezado de 4rem
 * (`svh`, para que la barra del navegador móvil no la haga saltar).
 */
export function Hero() {
  return (
    <section className="relative px-5 pb-16 pt-10 sm:px-6 lg:flex lg:min-h-[calc(100svh-4rem)] lg:flex-col lg:justify-center lg:py-10">
      <div className="mx-auto w-full max-w-6xl">
        <p
          className="hero-entra inline-flex items-center gap-2 rounded-full border border-violet-200 bg-white/80 py-1 pl-1 pr-3 text-xs font-semibold text-violet-700 backdrop-blur-sm"
          style={d(0)}
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-700 text-white">
            <Compass className="h-3.5 w-3.5" weight="fill" aria-hidden="true" />
          </span>
          {HERO.badge}
        </p>

        <h1
          className="hero-entra mt-5 text-[2.5rem] font-bold leading-[1.02] tracking-[-0.045em] text-gray-950 sm:text-6xl lg:text-[clamp(3.5rem,5.3vw,4.85rem)]"
          style={d(0.06)}
        >
          {HERO.headline.prefix}{" "}
          <span className="hero-subraya text-violet-700" style={d(0.6)}>
            {HERO.headline.highlight}
          </span>{" "}
          {/* En escritorio la promesa se parte justo donde cambia: lo que sí, lo que no. */}
          <span className="lg:block">{HERO.headline.suffix}</span>
        </h1>

        <div
          className="hero-entra mt-6 flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between lg:gap-12"
          style={d(0.14)}
        >
          <p className="max-w-[34rem] text-pretty text-lg leading-relaxed text-gray-600 sm:text-xl">{HERO.subtitle}</p>
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
            <BotonPrincipal href={DIAGNOSTIC_PATH}>
              {HERO.primaryCta}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </BotonPrincipal>
            <BotonPrincipal href={`#${RECIBES.id}`} variante="secundario">
              {HERO.secondaryCta}
            </BotonPrincipal>
          </div>
        </div>

        <div className="hero-entra mt-10 lg:mt-12" style={d(0.3)}>
          <InstrumentoHero />
        </div>
      </div>
    </section>
  )
}
