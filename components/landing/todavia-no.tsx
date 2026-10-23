import { TODAVIA_NO } from "@/lib/landing-content"
import { Reveal } from "./reveal"
import { Tachado } from "./tachado"

/**
 * Lo que distingue a Brújula de quien vive de venderte herramientas: los
 * "todavía no" del veredicto, como consejos tachados con su razón.
 *
 * Es una lista tipográfica, no tarjetas: el consejo que todos te dan va en
 * grande y se tacha al entrar en pantalla; la razón queda al lado, en
 * tamaño de lectura. Un solo filete arriba de cada renglón los separa.
 */
export function TodaviaNo() {
  return (
    <section className="border-t border-gray-100 bg-gray-950 px-5 py-20 text-white sm:px-6 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-2xl">
          <h2 className="text-3xl font-bold tracking-[-0.035em] sm:text-5xl">{TODAVIA_NO.title}</h2>
          <p className="mt-4 text-lg leading-relaxed text-gray-400">{TODAVIA_NO.description}</p>
        </Reveal>

        <ul className="mt-14">
          {TODAVIA_NO.tachados.map((item, index) => (
            <li key={item.consejo}>
              <Reveal
                delay={index * 0.08}
                className="grid gap-4 border-t border-white/10 py-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16 lg:py-12"
              >
                <p className="text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-gray-500 sm:text-5xl">
                  <Tachado delay={0.3}>«{item.consejo}»</Tachado>
                </p>
                <p className="max-w-[60ch] text-base leading-relaxed text-gray-300 lg:pt-2">{item.porque}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
