import type { CSSProperties } from "react"
import { ArrowRight, Compass } from "@phosphor-icons/react/dist/ssr"
import { DIAGNOSTIC_PATH, HERO, RECIBES } from "@/lib/landing-content"
import { BotonPrincipal } from "./boton-principal"
import { DialBrujula } from "./dial-brujula"
import { HeroSecuencia } from "./hero-secuencia"

/** Retardo como variable CSS para `.hero-entra` / `.hero-subraya`. */
function d(segundos: number): CSSProperties {
  return { "--d": `${segundos}s` } as CSSProperties
}

/**
 * Primera pantalla: qué hace Brújula, dicho como se lo diríamos al dueño, y
 * a la derecha la convergencia que muestra el producto completo, sobre la
 * carátula de una brújula. Contiene el único `h1` de la página.
 *
 * La entrada es CSS y escalonada (etiqueta → título → texto → botones) para
 * que se pinte sin esperar a JavaScript; después se marca "qué arreglar
 * primero" como se subraya una prioridad, y arranca la secuencia de la
 * ilustración. El dial es lo único que se mueve de forma continua.
 *
 * Desde `lg` la sección ocupa una pantalla descontando el encabezado fijo de
 * 4rem (`svh`, para que la barra del navegador móvil no la haga saltar).
 * Debajo de `lg` la altura es natural y el dial se recorta a los lados.
 */
export function Hero() {
  return (
    <section className="relative overflow-x-clip px-5 pb-16 pt-8 sm:px-6 sm:pt-12 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center lg:py-12">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14">
        <div>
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
            className="hero-entra mt-6 text-balance text-[2.6rem] font-bold leading-[1.04] tracking-[-0.045em] text-gray-950 sm:text-6xl lg:text-[3.5rem] xl:text-[4.1rem]"
            style={d(0.06)}
          >
            {HERO.headline.prefix}{" "}
            <span className="hero-subraya text-violet-700" style={d(0.65)}>
              {HERO.headline.highlight}
            </span>{" "}
            {HERO.headline.suffix}
          </h1>

          <p
            className="hero-entra mt-6 max-w-[34rem] text-pretty text-lg leading-relaxed text-gray-600 sm:text-xl"
            style={d(0.14)}
          >
            {HERO.subtitle}
          </p>

          <div className="hero-entra mt-9 flex flex-col gap-3 sm:flex-row sm:items-center" style={d(0.22)}>
            <BotonPrincipal href={DIAGNOSTIC_PATH}>
              {HERO.primaryCta}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </BotonPrincipal>
            <BotonPrincipal href={`#${RECIBES.id}`} variante="secundario">
              {HERO.secondaryCta}
            </BotonPrincipal>
          </div>
        </div>

        {/* `isolate`: el dial (-z-10) queda detrás de la ilustración sin salir de esta columna. */}
        <div className="relative isolate">
          <DialBrujula className="pointer-events-none absolute left-1/2 top-1/2 -z-10 aspect-square w-[118%] max-w-[600px] -translate-x-1/2 -translate-y-1/2" />
          <HeroSecuencia />
        </div>
      </div>
    </section>
  )
}
