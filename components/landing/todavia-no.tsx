import { ArrowDown, ArrowRight } from "@phosphor-icons/react/dist/ssr"
import { TODAVIA_NO } from "@/lib/landing-content"
import { Reveal } from "./reveal"
import { Tachado } from "./tachado"

/**
 * Color de la mitad "lo que te dicen" de cada tarjeta; la otra mitad siempre
 * es blanca. Cambia `MITAD` para probar otra. Las clases van completas para
 * que Tailwind las genere.
 * - tinta: violeta profundo de la marca (el elegido).
 * - grafito: gris pizarra oscuro; el contraste más fuerte entre ruido y claridad.
 */
const MITADES = {
  grafito: {
    fondo: "bg-slate-900",
    etiqueta: "text-slate-400",
    consejo: "text-slate-400",
    flecha: "border-slate-700 bg-slate-900 text-violet-300",
  },
  tinta: {
    fondo: "bg-violet-950",
    etiqueta: "text-white",
    // Blanco un poco atenuado: la raya del tachado es blanca sólida y así se sigue viendo.
    consejo: "text-white/70",
    flecha: "border-violet-800 bg-violet-950 text-white",
  },
} as const

const MITAD = MITADES.tinta

/**
 * Lo que distingue a Brújula de quien vive de venderte herramientas, como un
 * contrapunto en tarjetas partidas en dos tonos: en una mitad (de color) el
 * consejo que todos te dan, que se tacha al entrar en pantalla; en la otra
 * (blanca) lo que Brújula pone primero, con una razón corta. El contraste
 * entre las dos mitades es el mensaje: el ruido contra la claridad.
 *
 * La sección va sobre el fondo de la página, sin franja pintada; el corte lo
 * dan las mitades de color. Desde `lg` cada tarjeta se parte en dos columnas
 * con la flecha en la unión; en móvil se apila, con la flecha hacia abajo.
 */
export function TodaviaNo() {
  return (
    <section data-seccion="todavia-no" className="px-5 py-20 sm:px-6 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-2xl">
          <h2 className="text-3xl font-bold tracking-[-0.035em] text-gray-950 sm:text-5xl">{TODAVIA_NO.title}</h2>
          <p className="mt-4 text-lg leading-relaxed text-gray-600">{TODAVIA_NO.description}</p>
        </Reveal>

        <ol className="mt-12 space-y-4 lg:mt-14">
          {TODAVIA_NO.tachados.map((item, index) => (
            <li key={item.consejo}>
              <Reveal
                delay={index * 0.08}
                className="relative grid overflow-hidden rounded-2xl border border-gray-200 shadow-sm lg:grid-cols-2"
              >
                <div className={`flex flex-col justify-center p-6 sm:p-8 ${MITAD.fondo}`}>
                  <p className={`text-sm font-semibold ${MITAD.etiqueta}`}>{TODAVIA_NO.dicen}</p>
                  <p className={`mt-3 text-3xl font-bold leading-[1.1] tracking-[-0.03em] sm:text-4xl ${MITAD.consejo}`}>
                    <Tachado delay={0.2}>«{item.consejo}»</Tachado>
                  </p>
                </div>

                {/* La flecha va en la unión de las dos mitades. */}
                <span
                  aria-hidden="true"
                  className={`absolute left-1/2 top-1/2 z-10 hidden h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border lg:flex ${MITAD.flecha}`}
                >
                  <ArrowRight className="h-4 w-4" weight="bold" />
                </span>

                {/* Lo que va primero aparece después de tachar el consejo. */}
                <Reveal delay={0.55 + index * 0.08} className="bg-white p-6 sm:p-8 lg:pl-14">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-violet-800">
                    <ArrowDown className="h-3.5 w-3.5 lg:hidden" weight="bold" aria-hidden="true" />
                    {TODAVIA_NO.decimos}
                  </p>
                  <p className="mt-3 text-xl font-semibold leading-snug text-gray-950 sm:text-2xl">{item.enLugar}</p>
                  <p className="mt-2 text-base leading-relaxed text-gray-600">{item.porque}</p>
                </Reveal>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
