import { ArrowRight } from "@phosphor-icons/react/dist/ssr"
import { DIAGNOSTIC_PATH, FINAL_CTA } from "@/lib/landing-content"
import { BotonPrincipal } from "./boton-principal"
import { BrujulaCta } from "./brujula-cta"
import { Reveal } from "./reveal"

/**
 * Cierre de la landing: un panel en violeta tinta (el mismo tono de "Todavía
 * no") con el título, el botón y una nota que quita el miedo al clic. A la
 * derecha, la brújula del sitio en grande; al entrar en pantalla su aguja gira
 * hasta apuntar al botón (ver `BrujulaCta`).
 *
 * Panel y no franja a todo lo ancho: se lee como la última tarjeta del
 * recorrido. Desde `lg` texto y brújula van lado a lado; en móvil la brújula
 * va arriba, centrada y más chica, y la aguja apunta hacia abajo al botón.
 */
export function FinalCta() {
  return (
    <section className="px-5 py-16 sm:px-6 lg:py-24">
      <Reveal className="mx-auto grid max-w-6xl items-center gap-10 overflow-hidden rounded-3xl bg-violet-950 px-6 py-10 text-white sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12 lg:p-16">
        <div className="mx-auto w-44 sm:w-52 lg:order-2 lg:w-full lg:max-w-[20rem]">
          <BrujulaCta />
        </div>

        <div className="lg:order-1">
          <h2 className="text-balance text-3xl font-bold leading-[1.08] tracking-[-0.035em] sm:text-5xl">
            {FINAL_CTA.title}
          </h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-violet-200">{FINAL_CTA.subtitle}</p>
          <div className="mt-9 flex flex-col items-start gap-3">
            <BotonPrincipal href={DIAGNOSTIC_PATH} variante="claro">
              {FINAL_CTA.cta}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </BotonPrincipal>
            <p className="text-sm text-violet-300">{FINAL_CTA.nota}</p>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
