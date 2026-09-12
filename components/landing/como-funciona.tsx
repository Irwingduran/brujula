import Link from "next/link"
import type { Icon } from "@phosphor-icons/react"
import { ArrowRight, Check, ChatCircleDots, EnvelopeSimple, UserCircle } from "@phosphor-icons/react/dist/ssr"
import { COMO_FUNCIONA, DIAGNOSTIC_PATH, type PasoId } from "@/lib/landing-content"
import { Reveal } from "./reveal"

const ICONOS: Record<PasoId, Icon> = {
  datos: UserCircle,
  preguntas: ChatCircleDots,
  resultado: EnvelopeSimple,
}

/** Los tres pasos del wizard, con su tiempo, y la decisión que queda después. */
export function ComoFunciona() {
  return (
    <section id={COMO_FUNCIONA.id} className="scroll-mt-20 border-t border-gray-100 px-5 py-20 sm:px-6 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-600">{COMO_FUNCIONA.eyebrow}</p>
          <h2 className="mt-4 text-3xl font-bold tracking-[-0.035em] text-gray-950 sm:text-5xl">{COMO_FUNCIONA.title}</h2>
        </Reveal>

        <ol className="relative mt-14 grid gap-6 md:grid-cols-3">
          <span
            aria-hidden="true"
            className="absolute left-[16.66%] right-[16.66%] top-7 hidden h-px bg-gradient-to-r from-violet-200 via-violet-300 to-emerald-300 md:block"
          />
          {COMO_FUNCIONA.pasos.map((paso, index) => {
            const PasoIcon = ICONOS[paso.id]
            const ultimo = index === COMO_FUNCIONA.pasos.length - 1
            return (
              <li key={paso.id}>
                <Reveal delay={index * 0.08} className="relative flex h-full flex-col items-center text-center">
                  <span
                    className={`relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl border-4 border-white shadow-sm ${
                      ultimo ? "bg-emerald-50 text-emerald-700" : "bg-violet-50 text-violet-700"
                    }`}
                  >
                    <PasoIcon className="h-7 w-7" weight="fill" aria-hidden="true" />
                  </span>
                  <span className="mt-4 rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-600">
                    {paso.tiempo}
                  </span>
                  <h3 className="mt-3 text-lg font-semibold text-gray-950">{paso.titulo}</h3>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-gray-500">{paso.texto}</p>
                </Reveal>
              </li>
            )
          })}
        </ol>

        <Reveal className="mx-auto mt-14 flex max-w-3xl flex-col items-center gap-5 rounded-2xl border border-gray-200 bg-gray-50 p-6 text-center sm:p-8">
          <p className="text-base font-medium text-gray-800">{COMO_FUNCIONA.despues}</p>
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            {COMO_FUNCIONA.gratis.map((item) => (
              <li key={item} className="flex items-center gap-2 text-sm text-gray-500">
                <Check className="h-4 w-4 text-emerald-600" weight="bold" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
          <Link
            href={DIAGNOSTIC_PATH}
            className="group inline-flex items-center gap-2 rounded-xl bg-violet-700 px-7 py-4 text-sm font-semibold text-white shadow-lg shadow-violet-900/15 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
          >
            {COMO_FUNCIONA.cta}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </Reveal>
      </div>
    </section>
  )
}
