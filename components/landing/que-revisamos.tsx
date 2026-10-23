import type { ComponentType } from "react"
import type { Icon } from "@phosphor-icons/react"
import { Binoculars, ChatCircleText } from "@phosphor-icons/react/dist/ssr"
import { REVISAMOS } from "@/lib/landing-content"
import { ESCENAS, ESCENAS_DENTRO } from "./escenas"
import { Reveal } from "./reveal"

/**
 * Las dos mitades del diagnóstico lado a lado, en el orden real del producto:
 * a la izquierda lo que nos cuenta el dueño (la base, con sus tres temas
 * ilustrados) y a la derecha la mirada de fuera (los tres ejes del
 * veredicto, como complemento). Son dos columnas de renglones, no dos filas
 * de tarjetas: así se leen como dos partes que se suman, y la jerarquía la
 * marca el orden de lectura, no el peso visual. En móvil se apilan en ese
 * mismo orden.
 */
export function QueRevisamos() {
  return (
    <section id={REVISAMOS.id} className="scroll-mt-20 border-t border-gray-100 bg-gray-50 px-5 py-20 sm:px-6 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-[-0.035em] text-gray-950 sm:text-5xl">{REVISAMOS.title}</h2>
          <p className="mt-4 text-lg leading-relaxed text-gray-500">{REVISAMOS.description}</p>
        </Reveal>

        <div className="mt-16 grid gap-14 lg:grid-cols-2 lg:gap-0">
          <Columna
            Icon={ChatCircleText}
            titulo={REVISAMOS.dentro.titulo}
            texto={REVISAMOS.dentro.texto}
            renglones={REVISAMOS.dentro.temas.map((tema) => ({
              id: tema.id,
              Escena: ESCENAS_DENTRO[tema.id],
              pregunta: tema.pregunta,
              texto: tema.texto,
            }))}
            className="lg:pr-12"
          />
          <Columna
            Icon={Binoculars}
            titulo={REVISAMOS.fuera.titulo}
            texto={REVISAMOS.fuera.texto}
            renglones={REVISAMOS.fuera.escenas.map((escena) => ({
              id: escena.id,
              Escena: ESCENAS[escena.id],
              pregunta: escena.pregunta,
              texto: escena.texto,
            }))}
            className="lg:border-l lg:border-gray-200 lg:pl-12"
          />
        </div>
      </div>
    </section>
  )
}

interface Renglon {
  id: string
  Escena: ComponentType
  pregunta: string
  texto: string
}

/** Una mitad: quién la pone sobre la mesa, qué contiene y sus tres renglones. */
function Columna({
  Icon,
  titulo,
  texto,
  renglones,
  className,
}: {
  Icon: Icon
  titulo: string
  texto: string
  renglones: Renglon[]
  className: string
}) {
  return (
    <div className={className}>
      <Reveal className="flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
          <Icon className="h-6 w-6" weight="fill" aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-xl font-bold tracking-tight text-gray-950">{titulo}</h3>
          <p className="mt-1 text-sm leading-relaxed text-gray-600">{texto}</p>
        </div>
      </Reveal>

      <ol className="mt-8 space-y-8">
        {renglones.map(({ id, Escena, pregunta, texto }, index) => (
          <li key={id}>
            <Reveal
              delay={index * 0.08}
              className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6"
            >
              <div className="rounded-2xl border border-gray-200 bg-white px-2 pt-2">
                <Escena />
              </div>
              <div>
                <h4 className="text-lg font-bold tracking-tight text-gray-950">{pregunta}</h4>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{texto}</p>
              </div>
            </Reveal>
          </li>
        ))}
      </ol>
    </div>
  )
}
