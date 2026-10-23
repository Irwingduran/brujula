import Link from "next/link"
import { ArrowRight, Check } from "@phosphor-icons/react/dist/ssr"
import { COMO_FUNCIONA, DIAGNOSTIC_PATH } from "@/lib/landing-content"
import { ESCENAS_PASOS } from "./escenas"
import { Reveal } from "./reveal"

/**
 * Los tres pasos del wizard como una sola línea de tiempo, cada uno con la
 * viñeta que lo enseña (el formulario, la pregunta con sus opciones, el
 * resultado saliendo del sobre), y la decisión que queda después.
 *
 * Desde `md` los pasos van en fila unidos por la misma línea punteada del
 * hero: cada paso dibuja su tramo desde su chip de tiempo hasta el borde de
 * su columna (el renglón del chip se sale del `pr-8` con `-mr-8`) y, como las
 * columnas no tienen separación, los tramos se tocan. En móvil la línea
 * corre vertical por la izquierda.
 */
export function ComoFunciona() {
  return (
    <section id={COMO_FUNCIONA.id} className="scroll-mt-20 border-t border-gray-100 px-5 py-20 sm:px-6 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-[-0.035em] text-gray-950 sm:text-5xl">{COMO_FUNCIONA.title}</h2>
        </Reveal>

        <ol className="mx-auto mt-14 grid max-w-5xl md:grid-cols-3">
          {COMO_FUNCIONA.pasos.map((paso, index) => {
            const Escena = ESCENAS_PASOS[paso.id]
            const ultimo = index === COMO_FUNCIONA.pasos.length - 1
            return (
              <li
                key={paso.id}
                className={`border-l-2 border-dashed border-violet-200 pl-6 md:border-l-0 md:pl-0 md:pr-8 ${ultimo ? "pb-0" : "pb-12 md:pb-0"}`}
              >
                <Reveal delay={index * 0.12}>
                  <div className="max-w-[220px]">
                    <Escena />
                  </div>
                  <div className="mt-5 flex items-center gap-3 md:-mr-8">
                    <span className="shrink-0 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-200">
                      {paso.tiempo}
                    </span>
                    {!ultimo && (
                      <span aria-hidden="true" className="hidden flex-1 border-t-2 border-dashed border-violet-200 md:block" />
                    )}
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-gray-950">{paso.titulo}</h3>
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
                <Check className="h-4 w-4 text-violet-600" weight="bold" aria-hidden="true" />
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
