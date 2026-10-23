import { ArrowRight, Compass } from "@phosphor-icons/react/dist/ssr"
import { DIAGNOSTIC_PATH, FINAL_CTA } from "@/lib/landing-content"
import { BotonPrincipal } from "./boton-principal"
import { Reveal } from "./reveal"

export function FinalCta() {
  return (
    <section className="relative overflow-hidden bg-violet-700 px-5 py-20 text-white sm:px-6">
      <Reveal className="relative mx-auto max-w-3xl text-center">
        <Compass className="mx-auto h-10 w-10 text-violet-200" weight="fill" aria-hidden="true" />
        <h2 className="mt-5 text-3xl font-bold tracking-[-0.035em] sm:text-5xl">{FINAL_CTA.title}</h2>
        <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-violet-100">{FINAL_CTA.subtitle}</p>
        <BotonPrincipal href={DIAGNOSTIC_PATH} variante="claro" className="mt-8">
          {FINAL_CTA.cta}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </BotonPrincipal>
      </Reveal>
    </section>
  )
}
