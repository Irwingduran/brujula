import type { ComponentType } from "react"
import type { Icon } from "@phosphor-icons/react"
import { Binoculars, ChatCircleText } from "@phosphor-icons/react/dist/ssr"
import { REVISAMOS } from "@/lib/landing-content"
import { ESCENAS, ESCENAS_DENTRO } from "./escenas"
import { Reveal } from "./reveal"

/**
 * Las dos mitades del diagnóstico, en el orden real del producto: primero lo
 * que nos cuenta el dueño (la base, con sus tres temas ilustrados) y después
 * la mirada de fuera (los tres ejes del veredicto, como complemento). El
 * bloque interno va primero y con tarjetas del mismo tamaño: la jerarquía la
 * marca el orden, no el peso visual.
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

        <Mitad Icon={ChatCircleText} titulo={REVISAMOS.dentro.titulo} texto={REVISAMOS.dentro.texto} />
        <ol className="mt-8 grid gap-6 md:grid-cols-3">
          {REVISAMOS.dentro.temas.map((tema, index) => (
            <Tarjeta
              key={tema.id}
              Escena={ESCENAS_DENTRO[tema.id]}
              pregunta={tema.pregunta}
              texto={tema.texto}
              index={index}
            />
          ))}
        </ol>

        <Mitad Icon={Binoculars} titulo={REVISAMOS.fuera.titulo} texto={REVISAMOS.fuera.texto} />
        <ol className="mt-8 grid gap-6 md:grid-cols-3">
          {REVISAMOS.fuera.escenas.map((escena, index) => (
            <Tarjeta
              key={escena.id}
              Escena={ESCENAS[escena.id]}
              pregunta={escena.pregunta}
              texto={escena.texto}
              index={index}
            />
          ))}
        </ol>
      </div>
    </section>
  )
}

/** Encabezado de cada mitad: quién la pone sobre la mesa y qué contiene. */
function Mitad({ Icon, titulo, texto }: { Icon: Icon; titulo: string; texto: string }) {
  return (
    <Reveal className="mt-16 flex items-start gap-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
        <Icon className="h-6 w-6" weight="fill" aria-hidden="true" />
      </span>
      <div>
        <h3 className="text-xl font-bold tracking-tight text-gray-950">{titulo}</h3>
        <p className="mt-1 text-sm leading-relaxed text-gray-600">{texto}</p>
      </div>
    </Reveal>
  )
}

function Tarjeta({
  Escena,
  pregunta,
  texto,
  index,
}: {
  Escena: ComponentType
  pregunta: string
  texto: string
  index: number
}) {
  return (
    <li>
      <Reveal
        delay={index * 0.08}
        className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
      >
        <div className="bg-gray-50 px-8 pt-6 pb-2">
          <Escena />
        </div>
        <div className="flex flex-1 flex-col px-6 pb-6 pt-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">0{index + 1}</p>
          <h4 className="mt-1 text-xl font-bold tracking-tight text-gray-950">{pregunta}</h4>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">{texto}</p>
        </div>
      </Reveal>
    </li>
  )
}
