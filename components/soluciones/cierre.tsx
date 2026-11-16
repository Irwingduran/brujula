import { ArrowRight } from "@phosphor-icons/react/dist/ssr"
import { BotonPrincipal } from "@/components/landing/boton-principal"
import { BrujulaCta } from "@/components/landing/brujula-cta"
import { Reveal } from "@/components/landing/reveal"
import { DIAGNOSTIC_PATH } from "@/lib/landing-content"
import { CIERRE } from "@/lib/soluciones-content"

/**
 * Cierre de /soluciones. Mismo patrón que el de la landing —panel en violeta
 * tinta, la brújula apuntando al botón— con copy propio: después de ver el
 * catálogo, la pregunta no es cuál comprar, es cuál te toca.
 */
export function Cierre() {
  return (
    <section className="px-5 py-16 sm:px-6 lg:py-24">
      <Reveal className="mx-auto grid max-w-6xl items-center gap-10 overflow-hidden rounded-3xl bg-violet-950 px-6 py-10 text-white sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12 lg:p-16">
        <div className="mx-auto w-44 sm:w-52 lg:order-2 lg:w-full lg:max-w-[20rem]">
          <BrujulaCta />
        </div>

        <div className="lg:order-1">
          <h2 className="text-balance text-3xl font-bold leading-[1.08] tracking-[-0.035em] sm:text-5xl">
            {CIERRE.title}
          </h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-violet-200">{CIERRE.subtitle}</p>
          <div className="mt-9 flex flex-col items-start gap-3">
            <BotonPrincipal href={DIAGNOSTIC_PATH} variante="claro">
              {CIERRE.cta}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </BotonPrincipal>
            <p className="text-sm text-violet-300">{CIERRE.nota}</p>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
