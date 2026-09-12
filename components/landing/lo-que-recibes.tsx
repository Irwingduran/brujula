import { Compass, Eye, EyeSlash, MagnifyingGlass, Warning } from "@phosphor-icons/react/dist/ssr"
import { RECIBES, type PlanEstado } from "@/lib/landing-content"
import { Reveal } from "./reveal"

const ESTADO: Record<PlanEstado, string> = {
  ahora: "bg-violet-700 text-white",
  despues: "bg-violet-100 text-violet-800",
  no: "bg-gray-100 text-gray-500 line-through decoration-gray-400",
}

/** Encabezado de bloque, igual al del resultado real. */
function Etiqueta({
  Icon,
  className,
  children,
}: {
  Icon: typeof Eye
  className: string
  children: React.ReactNode
}) {
  return (
    <p className={`flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] ${className}`}>
      <Icon className="h-4 w-4" weight="fill" aria-hidden="true" />
      {children}
    </p>
  )
}

const PARTES = [
  { label: RECIBES.vimos.label, texto: "Cada cosa que afirmamos trae de dónde salió: lo que nos contaste o lo que vimos en tu sitio." },
  { label: RECIBES.porque.label, texto: "No una lista de fallas: la razón de fondo, contada como pasa en tu negocio." },
  { label: RECIBES.plan.label, texto: "Primero, después y todavía no. Con una forma de saber si funcionó." },
  { label: RECIBES.faltante.label, texto: RECIBES.nota },
] as const

/**
 * Anatomía del resultado: a la izquierda, qué es cada parte; a la derecha, el
 * documento tal como lo lee el dueño. Misma jerarquía y colores que
 * `V2DiagnosisSummary`, para que lo que se enseña aquí sea lo que se entrega.
 */
export function LoQueRecibes() {
  return (
    <section id={RECIBES.id} className="scroll-mt-20 px-5 py-20 sm:px-6 lg:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <Reveal>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-600">{RECIBES.eyebrow}</p>
          <h2 className="mt-4 text-3xl font-bold tracking-[-0.035em] text-gray-950 sm:text-4xl lg:text-[2.6rem] lg:leading-[1.1]">{RECIBES.title}</h2>
          <p className="mt-4 text-lg leading-relaxed text-gray-500">{RECIBES.description}</p>

          <ol className="mt-10 space-y-6">
            {PARTES.map((parte, index) => (
              <li key={parte.label} className="flex gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-violet-200 bg-violet-50 text-xs font-bold text-violet-700">
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-base font-semibold text-gray-950">{parte.label}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-gray-500">{parte.texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </Reveal>

        <Reveal delay={0.1}>
          <figure className="relative">
            <div className="absolute -inset-8 z-0 rounded-full bg-violet-300/15 blur-3xl" aria-hidden="true" />
            <div className="relative z-10 space-y-4">
              {/* 1 · Lo que vimos */}
              <div className="rounded-2xl border border-gray-200 border-l-4 border-l-rose-500 bg-white p-5 shadow-sm sm:p-6">
                <Etiqueta Icon={Warning} className="text-rose-600">
                  {RECIBES.vimos.label}
                </Etiqueta>
                <ul className="mt-4 space-y-3">
                  {RECIBES.vimos.items.map((item, index) => (
                    <li key={item.texto} className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-xs font-bold text-rose-700">
                        {index + 1}
                      </span>
                      <div>
                        <p className="text-sm font-medium leading-snug text-gray-900">{item.texto}</p>
                        <p className="mt-0.5 flex items-start gap-1.5 text-xs text-gray-500">
                          <MagnifyingGlass className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                          {item.evidencia}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 2 · Por qué te pasa */}
              <div className="rounded-2xl border border-gray-200 border-l-4 border-l-amber-500 bg-white p-5 shadow-sm sm:p-6">
                <Etiqueta Icon={Compass} className="text-amber-700">
                  {RECIBES.porque.label}
                </Etiqueta>
                <p className="mt-3 text-base font-bold tracking-tight text-gray-950">{RECIBES.porque.titulo}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{RECIBES.porque.texto}</p>
              </div>

              {/* 3 · Qué hacer */}
              <div className="rounded-2xl border border-gray-200 border-l-4 border-l-violet-700 bg-white p-5 shadow-sm sm:p-6">
                <Etiqueta Icon={Compass} className="text-violet-700">
                  {RECIBES.plan.label}
                </Etiqueta>
                <ol className="mt-4 space-y-3">
                  {RECIBES.plan.pasos.map((paso) => (
                    <li key={paso.horizonte} className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 w-[5.5rem] shrink-0 rounded-full px-2 py-0.5 text-center text-[10px] font-bold uppercase tracking-wider ${ESTADO[paso.estado]}`}
                      >
                        {paso.horizonte}
                      </span>
                      <div>
                        <p className={`text-sm leading-snug ${paso.estado === "no" ? "text-gray-500" : "text-gray-900"}`}>
                          {paso.texto}
                        </p>
                        {paso.medida && (
                          <p className="mt-0.5 text-xs text-gray-500">
                            <span className="font-semibold text-gray-600">
                              {paso.estado === "ahora" ? "Cómo saber si funcionó: " : "Cuándo: "}
                            </span>
                            {paso.medida}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {/* 4 · Lo que no pudimos ver */}
              <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-5 sm:p-6">
                <Etiqueta Icon={EyeSlash} className="text-gray-500">
                  {RECIBES.faltante.label}
                </Etiqueta>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{RECIBES.faltante.texto}</p>
              </div>
            </div>
            <figcaption className="relative z-10 mt-3 text-right text-[11px] text-gray-400">{RECIBES.disclaimer}</figcaption>
          </figure>
        </Reveal>
      </div>
    </section>
  )
}
