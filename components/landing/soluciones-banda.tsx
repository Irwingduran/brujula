"use client"

import Link from "next/link"
import { ArrowRight } from "@phosphor-icons/react/dist/ssr"
import { motion } from "framer-motion"
import { useMenosMovimiento } from "@/hooks/use-menos-movimiento"
import { PIEZAS, SOLUCIONES_PATH } from "@/lib/soluciones-content"
import { Reveal } from "./reveal"

/** Tres piezas, una por tipo de problema, como muestra de lo que existe. */
const MUESTRA = ["seguimiento-automatico", "agente-whatsapp", "numeros-en-una-pantalla"] as const

/**
 * Banda que lleva a /soluciones, justo después de "Todavía no".
 *
 * El orden es el argumento: primero lo que no te vamos a vender, luego lo que
 * sí existe. Cada muestra se lee como la tarjeta de la otra página —el antes
 * tachado, el después en firme— para que al llegar allá nada sea nuevo.
 *
 * El contenido sale de `lib/soluciones-content.ts`: una sola fuente para las
 * dos páginas, así no se contradicen cuando una cambie.
 */
export function SolucionesBanda() {
  const reducir = useMenosMovimiento()
  const piezas = MUESTRA.map((id) => PIEZAS.find((pieza) => pieza.id === id)).filter(Boolean)

  return (
    <section data-seccion="soluciones" className="px-5 py-20 sm:px-6 lg:py-28">
      <Reveal className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">
              Y cuando sí toca
            </p>
            <h2 className="mt-3 max-w-2xl text-balance text-3xl font-bold leading-[1.1] tracking-[-0.035em] sm:text-4xl">
              Lo que podemos construir, cuando tu plan lo pide.
            </h2>
          </div>

          <Link
            href={SOLUCIONES_PATH}
            className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold text-violet-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
          >
            Ver todas las soluciones
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </div>

        <ul className="mt-10 grid gap-4 lg:grid-cols-3">
          {piezas.map((pieza, i) => (
            <motion.li
              key={pieza!.id}
              initial={false}
              whileHover={reducir ? undefined : { y: -4 }}
              whileTap={reducir ? undefined : { scale: 0.985 }}
              transition={{ type: "spring", stiffness: 320, damping: 24 }}
            >
              <Link
                href={SOLUCIONES_PATH}
                className="flex h-full flex-col rounded-2xl border border-border bg-card p-6 transition-colors hover:border-violet-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
                style={{ transitionDelay: `${i * 20}ms` }}
              >
                <p className="text-base font-semibold text-slate-900">{pieza!.nombre}</p>

                {/* Mismas dos mitades que la tarjeta de /soluciones, en chico.
                    Sin tachado: ahí la raya cruza un consejo de tres palabras,
                    aquí cruzaría tres renglones y dejaría de leerse. */}
                <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-rose-700">Hoy</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{pieza!.hoy}</p>

                <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">
                  Con esto
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-800">{pieza!.conEsto}</p>

                <p className="mt-auto pt-5 text-xs text-muted-foreground">{pieza!.tarda}</p>
              </Link>
            </motion.li>
          ))}
        </ul>
      </Reveal>
    </section>
  )
}
