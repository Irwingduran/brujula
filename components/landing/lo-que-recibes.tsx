import type { ReactNode } from "react"
import { ArrowBendRightDown, Compass, EyeSlash, MagnifyingGlass, Warning } from "@phosphor-icons/react/dist/ssr"
import { RECIBES, type PlanEstado } from "@/lib/landing-content"
import { Reveal } from "./reveal"

const ESTADO: Record<PlanEstado, string> = {
  ahora: "bg-violet-700 text-white",
  despues: "bg-violet-100 text-violet-800",
  no: "bg-rose-50 text-rose-700",
}

/**
 * Anatomía del resultado como documento anotado: un solo ejemplo, corto, y
 * al margen de cada bloque una nota de una línea con para qué sirve (como
 * las notas que uno escribe junto a un papel). Antes una lista explicaba en
 * párrafos lo mismo que el documento ya mostraba; ahora se lee la mitad.
 *
 * Mismos bloques y colores que `V2DiagnosisSummary`, para que lo que se
 * enseña aquí sea lo que se entrega; "Por qué te pasa" va en violeta claro en
 * vez de ámbar porque la landing usa sólo dos acentos. El plan es el mismo
 * del caso "Seguimiento" del hero: la página cuenta una sola historia.
 *
 * Desde `lg` la nota va a la izquierda, alineada con su bloque y unida por
 * una línea punteada; en móvil va encima del bloque.
 */
export function LoQueRecibes() {
  return (
    <section id={RECIBES.id} className="scroll-mt-20 px-5 py-20 sm:px-6 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-2xl">
          <h2 className="text-3xl font-bold tracking-[-0.035em] text-gray-950 sm:text-4xl lg:text-[2.6rem] lg:leading-[1.1]">
            {RECIBES.title}
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-gray-600">{RECIBES.description}</p>
        </Reveal>

        <figure className="mt-12 lg:mt-14">
          <div className="space-y-6 lg:space-y-4">
            <Anotado nota={RECIBES.vimos.nota} delay={0}>
              <Bloque borde="border-l-rose-500">
                <Etiqueta Icon={Warning} className="text-rose-600">
                  {RECIBES.vimos.label}
                </Etiqueta>
                <ul className="mt-3 space-y-3">
                  {RECIBES.vimos.items.map((item) => (
                    <li key={item.texto}>
                      <p className="text-base font-medium leading-snug text-gray-900">{item.texto}</p>
                      <p className="mt-1 flex items-start gap-1.5 text-sm text-gray-600">
                        <MagnifyingGlass className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-500" aria-hidden="true" />
                        {item.evidencia}
                      </p>
                    </li>
                  ))}
                </ul>
              </Bloque>
            </Anotado>

            <Anotado nota={RECIBES.porque.nota} delay={0.06}>
              <Bloque borde="border-l-violet-300">
                <Etiqueta Icon={Compass} className="text-violet-600">
                  {RECIBES.porque.label}
                </Etiqueta>
                <p className="mt-2 text-lg font-bold tracking-tight text-gray-950">{RECIBES.porque.titulo}</p>
              </Bloque>
            </Anotado>

            <Anotado nota={RECIBES.plan.nota} delay={0.12}>
              <Bloque borde="border-l-violet-700">
                <Etiqueta Icon={Compass} className="text-violet-700">
                  {RECIBES.plan.label}
                </Etiqueta>
                <ol className="mt-3 space-y-3">
                  {RECIBES.plan.pasos.map((paso) => (
                    <li key={paso.horizonte} className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 w-24 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-bold uppercase ${ESTADO[paso.estado]}`}
                      >
                        {paso.horizonte}
                      </span>
                      <div>
                        <p className="text-base leading-snug text-gray-900">
                          {paso.estado === "no" ? <s className="text-gray-600 decoration-rose-400">{paso.texto}</s> : paso.texto}
                        </p>
                        {paso.medida && (
                          <p className="mt-1 text-sm text-gray-600">
                            <span className="font-semibold text-gray-700">Cómo saber si funcionó: </span>
                            {paso.medida}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </Bloque>
            </Anotado>

            <Anotado nota={RECIBES.faltante.nota} delay={0.18}>
              <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/90 p-5 sm:p-6">
                <Etiqueta Icon={EyeSlash} className="text-gray-600">
                  {RECIBES.faltante.label}
                </Etiqueta>
                <p className="mt-2 text-base text-gray-700">{RECIBES.faltante.texto}</p>
              </div>
            </Anotado>
          </div>

          <figcaption className="mt-4 text-xs text-gray-500 lg:pl-[20rem]">{RECIBES.disclaimer}</figcaption>
        </figure>
      </div>
    </section>
  )
}

/**
 * Un renglón del documento: la nota al margen y su bloque. Al pasar el
 * puntero, la nota se pinta de violeta y el bloque se eleva un poco, para que
 * quede claro qué explica a qué.
 */
function Anotado({ nota, delay, children }: { nota: string; delay: number; children: ReactNode }) {
  return (
    <Reveal delay={delay} className="group grid gap-2 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-8">
      <p className="flex items-start gap-2 text-base font-medium text-gray-700 transition-colors group-hover:text-violet-800 lg:justify-end lg:pt-6 lg:text-right">
        <ArrowBendRightDown className="mt-1 h-4 w-4 shrink-0 text-violet-500 lg:hidden" weight="bold" aria-hidden="true" />
        <span className="text-balance">{nota}</span>
        {/* Línea punteada que une la nota con su bloque. */}
        <span aria-hidden="true" className="mt-3 hidden w-6 shrink-0 border-t border-dashed border-violet-300 lg:block" />
      </p>
      <div className="transition-transform duration-200 group-hover:-translate-y-0.5">{children}</div>
    </Reveal>
  )
}

/** Bloque del documento con su borde de color, igual al del resultado real. */
function Bloque({ borde, children }: { borde: string; children: ReactNode }) {
  return (
    <div
      className={`rounded-2xl border border-gray-200 border-l-4 bg-white p-5 shadow-sm transition-shadow group-hover:shadow-md sm:p-6 ${borde}`}
    >
      {children}
    </div>
  )
}

/** Encabezado de bloque, igual al del resultado real. */
function Etiqueta({ Icon, className, children }: { Icon: typeof Compass; className: string; children: ReactNode }) {
  return (
    <p className={`flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] ${className}`}>
      <Icon className="h-4 w-4" weight="fill" aria-hidden="true" />
      {children}
    </p>
  )
}
