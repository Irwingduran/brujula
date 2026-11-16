"use client"

import { ArrowRight } from "@phosphor-icons/react/dist/ssr"
import { motion } from "framer-motion"
import { BotonPrincipal } from "@/components/landing/boton-principal"
import { Caratula, Rosa } from "@/components/brujula-svg"
import { useMenosMovimiento } from "@/hooks/use-menos-movimiento"
import { DIAGNOSTIC_PATH } from "@/lib/landing-content"
import { DOLORES, ENTRADA, rumboDe } from "@/lib/soluciones-content"

/**
 * Entrada de /soluciones. No es un hero con demo —ése es del inicio y no se
 * repite—, pero sí tiene un elemento visual propio: el dial.
 *
 * El dial es la misma brújula del sitio con seis marcas, una por problema, cada
 * una en su rumbo. Dice de un vistazo lo que la página tarda siete pantallas en
 * contar: son seis, y cada una apunta a otro lado. No es un adorno importado;
 * es el instrumento del producto usado como índice.
 */
export function Entrada() {
  const reducir = useMenosMovimiento()

  return (
    <section className="px-5 pb-6 pt-24 sm:px-6 lg:pb-10 lg:pt-32">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">{ENTRADA.badge}</p>

          <h1 className="mt-4 text-balance text-4xl font-bold leading-[1.05] tracking-[-0.035em] sm:text-6xl">
            {ENTRADA.headline.prefix}{" "}
            <span className="text-violet-700">{ENTRADA.headline.highlight}</span> {ENTRADA.headline.suffix}
          </h1>

          <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground">
            {ENTRADA.subtitle}
          </p>

          <div className="mt-9">
            <BotonPrincipal href={DIAGNOSTIC_PATH}>
              {ENTRADA.ctaPrimario}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </BotonPrincipal>
          </div>
        </div>

        <Dial reducir={reducir} />
      </div>
    </section>
  )
}

/** Diámetro del dial en la caja de 400 × 400 de las piezas de la brújula. */
const RADIO_MARCA = 168

function Dial({ reducir }: { reducir: boolean }) {
  return (
    <motion.div
      aria-hidden="true"
      className="relative mx-auto w-56 sm:w-72 lg:w-full lg:max-w-[22rem]"
      initial={reducir ? false : { opacity: 0, scale: 0.92, rotate: -12 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 120, damping: 18, delay: 0.1 }}
    >
      <div className="relative aspect-square opacity-90">
        <div className="absolute inset-0">
          <Caratula paso={15} numeros={false} />
        </div>
        <div className="absolute inset-[18%]">
          <Rosa tamLetra={0} />
        </div>

        {/* Una marca por problema, en su rumbo. */}
        <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full">
          {DOLORES.map((dolor, i) => {
            const grados = i * 60
            return (
              <g key={dolor.id} transform={`rotate(${grados} 200 200)`}>
                <line
                  x1="200"
                  y1={200 - RADIO_MARCA - 14}
                  x2="200"
                  y2={200 - RADIO_MARCA + 10}
                  className="stroke-violet-700"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <circle
                  cx="200"
                  cy={200 - RADIO_MARCA - 22}
                  r="4"
                  className="fill-violet-700"
                  style={{ opacity: 0.9 - i * 0.07 }}
                />
                <title>{`${rumboDe(i)} ${dolor.titulo}`}</title>
              </g>
            )
          })}
        </svg>
      </div>

      <p className="mt-4 text-center font-mono text-xs tabular-nums text-muted-foreground">
        Seis problemas · seis rumbos
      </p>
    </motion.div>
  )
}
