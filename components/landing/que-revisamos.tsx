import { ChatCircleText } from "@phosphor-icons/react/dist/ssr"
import { REVISAMOS } from "@/lib/landing-content"
import { ESCENAS } from "./escenas"
import { Reveal } from "./reveal"

/**
 * Los tres ejes del veredicto, cada uno con la escena que lo ilustra: lo que
 * hace un cliente nuevo y lo que Brújula revisa en ese momento. Cierra con el
 * puente hacia el cuestionario, que es la otra mitad del diagnóstico.
 */
export function QueRevisamos() {
  return (
    <section id={REVISAMOS.id} className="scroll-mt-20 border-t border-gray-100 bg-gray-50 px-5 py-20 sm:px-6 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-600">{REVISAMOS.eyebrow}</p>
          <h2 className="mt-4 text-3xl font-bold tracking-[-0.035em] text-gray-950 sm:text-5xl">{REVISAMOS.title}</h2>
          <p className="mt-4 text-lg leading-relaxed text-gray-500">{REVISAMOS.description}</p>
        </Reveal>

        <ol className="mt-14 grid gap-6 md:grid-cols-3">
          {REVISAMOS.escenas.map((escena, index) => {
            const Escena = ESCENAS[escena.id]
            return (
              <li key={escena.id}>
                <Reveal
                  delay={index * 0.08}
                  className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
                >
                  <div className="bg-gray-50 px-8 pt-6 pb-2">
                    <Escena />
                  </div>
                  <div className="flex flex-1 flex-col px-6 pb-6 pt-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">0{index + 1}</p>
                    <h3 className="mt-1 text-xl font-bold tracking-tight text-gray-950">{escena.pregunta}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-gray-600">{escena.texto}</p>
                  </div>
                </Reveal>
              </li>
            )
          })}
        </ol>

        <Reveal className="mx-auto mt-10 flex max-w-3xl gap-4 rounded-2xl border border-violet-100 bg-white p-5 sm:p-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
            <ChatCircleText className="h-6 w-6" weight="fill" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-gray-950">{REVISAMOS.luego.titulo}</h3>
            <p className="mt-1 text-sm leading-relaxed text-gray-600">{REVISAMOS.luego.texto}</p>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
