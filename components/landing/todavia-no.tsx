import { Prohibit } from "@phosphor-icons/react/dist/ssr"
import { TODAVIA_NO } from "@/lib/landing-content"
import { Reveal } from "./reveal"

/**
 * Lo que distingue a Brújula de quien vive de venderte herramientas: los
 * "todavía no" del veredicto, como consejos tachados con su razón.
 */
export function TodaviaNo() {
  return (
    <section className="border-t border-gray-100 bg-gray-950 px-5 py-20 text-white sm:px-6 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-300">{TODAVIA_NO.eyebrow}</p>
          <h2 className="mt-4 text-3xl font-bold tracking-[-0.035em] sm:text-5xl">{TODAVIA_NO.title}</h2>
          <p className="mt-4 text-lg leading-relaxed text-gray-400">{TODAVIA_NO.description}</p>
        </Reveal>

        <ul className="mt-14 grid gap-5 md:grid-cols-3">
          {TODAVIA_NO.tachados.map((item, index) => (
            <li key={item.consejo}>
              <Reveal delay={index * 0.08} className="flex h-full flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-6">
                <p className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
                    <Prohibit className="h-5 w-5" weight="bold" aria-hidden="true" />
                  </span>
                  <span className="text-xl font-bold tracking-tight text-gray-400 line-through decoration-rose-400 decoration-2">
                    {item.consejo}
                  </span>
                </p>
                <p className="mt-4 text-sm leading-relaxed text-gray-300">{item.porque}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
