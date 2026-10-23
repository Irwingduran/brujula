"use client"

import { useEffect, useState } from "react"
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useSpring,
  useTime,
  useTransform,
  type MotionValue,
} from "framer-motion"
import { ArrowRight, Compass } from "@phosphor-icons/react"
import { HERO_INSTRUMENTO, type CasoHero } from "@/lib/landing-content"

/**
 * Demo del producto en el hero: eliges qué te pasa, la aguja de la brújula
 * gira hacia un rumbo y aparece el plan de ese caso (primero, después,
 * todavía no). Tres zonas de un mismo panel, no tres tarjetas.
 *
 * - El caso inicial se pinta completo desde el servidor: sin JavaScript se
 *   ve el primer plan y la aguja ya apunta a su rumbo.
 * - Cambiar de caso actualiza el estado al instante; la aguja (resorte con un
 *   poco de rebote, como una brújula de verdad) y el plan (`AnimatePresence`)
 *   lo siguen y se pueden interrumpir con otro clic.
 * - Lo único que se mueve solo es la aguja, que tiembla apenas. Con
 *   movimiento reducido no tiembla y gira sin rebote.
 * - No hay rotación automática de casos: el cambio siempre lo decide quien lee.
 */
export function InstrumentoHero() {
  const casos = HERO_INSTRUMENTO.casos
  const [indice, setIndice] = useState(0)
  const caso = casos[indice]

  return (
    <div className="grid overflow-hidden rounded-3xl border border-gray-200/80 bg-white/90 shadow-xl shadow-violet-950/5 backdrop-blur-md lg:grid-cols-[minmax(0,0.9fr)_15rem_minmax(0,1.3fr)]">
      {/* 1 · Qué te pasa */}
      <div className="p-5 sm:p-6 lg:p-7">
        <p id="instrumento-pregunta" className="text-sm font-semibold text-gray-600">
          {HERO_INSTRUMENTO.pregunta}
        </p>
        <div role="group" aria-labelledby="instrumento-pregunta" className="mt-3 flex flex-col gap-2">
          {casos.map((c, i) => (
            <Opcion key={c.id} caso={c} activa={i === indice} onElegir={() => setIndice(i)} />
          ))}
        </div>
      </div>

      {/* 2 · La brújula */}
      <div className="flex items-center gap-5 border-t border-gray-100 px-5 py-5 sm:px-6 lg:flex-col lg:justify-center lg:gap-4 lg:border-l lg:border-t-0 lg:px-8">
        <Aguja angulo={caso.angulo} />
        <div className="min-w-0 lg:text-center">
          <p className="text-xs font-semibold text-gray-500">{HERO_INSTRUMENTO.rumboLabel}</p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={caso.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="mt-0.5 text-base font-bold tracking-tight text-violet-800 lg:max-w-[12rem]"
            >
              {caso.rumbo}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>

      {/* 3 · El plan de ese caso */}
      <div className="flex flex-col border-t border-gray-100 p-5 sm:p-6 lg:border-l lg:border-t-0 lg:p-7">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-600">
          <Compass className="h-4 w-4 text-violet-700" weight="fill" aria-hidden="true" />
          {HERO_INSTRUMENTO.planLabel}
        </p>

        <div aria-live="polite" className="mt-4 min-h-[13rem] sm:min-h-[11rem]">
          <AnimatePresence mode="wait" initial={false}>
            <Plan key={caso.id} caso={caso} />
          </AnimatePresence>
        </div>

        <p className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500">{HERO_INSTRUMENTO.disclaimer}</p>
      </div>
    </div>
  )
}

function Opcion({ caso, activa, onElegir }: { caso: CasoHero; activa: boolean; onElegir: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onElegir}
      aria-pressed={activa}
      whileTap={{ scale: 0.98 }}
      transition={{ type: "spring", stiffness: 400, damping: 24 }}
      className={`group relative flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 ${
        activa ? "text-violet-900" : "text-gray-700 hover:bg-gray-50 hover:text-gray-950"
      }`}
    >
      {/* El fondo de la opción elegida se desliza entre opciones (layoutId). */}
      {activa && (
        <motion.span
          layoutId="instrumento-activa"
          className="absolute inset-0 rounded-xl bg-violet-50 ring-1 ring-violet-200"
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
          aria-hidden="true"
        />
      )}
      <span className="relative">{caso.sintoma}</span>
      <ArrowRight
        className={`relative h-4 w-4 shrink-0 transition-all ${
          activa ? "translate-x-0 text-violet-700 opacity-100" : "-translate-x-1 opacity-0 group-hover:opacity-50"
        }`}
        aria-hidden="true"
      />
    </motion.button>
  )
}

const PASO = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] } },
} as const

/** Primero, después y todavía no del caso elegido; entra escalonado (40 ms). */
function Plan({ caso }: { caso: CasoHero }) {
  return (
    <motion.ol
      initial="hidden"
      animate="visible"
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
      className="space-y-3"
    >
      <motion.li variants={PASO} className="flex items-start gap-3">
        <Horizonte className="bg-violet-700 text-white">Primero</Horizonte>
        <p className="text-base leading-snug text-gray-900">{caso.primero}</p>
      </motion.li>
      <motion.li variants={PASO} className="flex items-start gap-3">
        <Horizonte className="bg-violet-100 text-violet-800">Después</Horizonte>
        <p className="text-base leading-snug text-gray-800">{caso.despues}</p>
      </motion.li>
      <motion.li variants={PASO} className="flex items-start gap-3">
        <Horizonte className="bg-rose-50 text-rose-700">Todavía no</Horizonte>
        <p className="text-base leading-snug text-gray-600">
          <s className="decoration-rose-400">{caso.no.tachado}</s>: {caso.no.razon}
        </p>
      </motion.li>
    </motion.ol>
  )
}

function Horizonte({ className, children }: { className: string; children: string }) {
  return (
    <span
      className={`mt-0.5 inline-flex w-24 shrink-0 items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold uppercase ${className}`}
    >
      {children}
    </span>
  )
}

/** Marcas del aro: una cada 10°, largas en los cuatro cardinales. */
const MARCAS = Array.from({ length: 36 }, (_, i) => i * 10)
/** Letras cardinales derechas (sin girar), a 56 unidades del centro. */
const CARDINALES = [
  { letra: "N", x: 100, y: 44 },
  { letra: "E", x: 156, y: 100 },
  { letra: "S", x: 100, y: 156 },
  { letra: "O", x: 44, y: 100 },
]

/**
 * Brújula con la aguja hacia `angulo`. El giro es un resorte con poco
 * amortiguamiento (pasa un poco y regresa, como una aguja real) y encima un
 * temblor de ±1.2° que nunca se detiene. Con movimiento reducido, ni rebote
 * ni temblor.
 */
function Aguja({ angulo }: { angulo: number }) {
  const reducir = useReducedMotion() ?? false
  const giro = useSpring(angulo, { stiffness: 70, damping: 9 })
  const tiempo = useTime()
  const rotacion = useTransform([giro, tiempo] as MotionValue<number>[], ([g, t]: number[]) =>
    reducir ? g : g + Math.sin(t / 650) * 1.2,
  )

  // Con movimiento reducido salta directo al rumbo: sin resorte ni rebote.
  useEffect(() => {
    if (reducir) giro.jump(angulo)
    else giro.set(angulo)
  }, [angulo, giro, reducir])

  return (
    <div aria-hidden="true" className="relative h-28 w-28 shrink-0 sm:h-32 sm:w-32 lg:h-44 lg:w-44">
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full">
        <circle cx="100" cy="100" r="96" fill="white" stroke="currentColor" className="text-violet-200" strokeWidth="2" />
        <circle cx="100" cy="100" r="74" fill="none" stroke="currentColor" className="text-violet-100" strokeWidth="1.5" />
        {MARCAS.map((a) => {
          const larga = a % 90 === 0
          return (
            <line
              key={a}
              x1="100"
              y1="8"
              x2="100"
              y2={larga ? 22 : 15}
              stroke="currentColor"
              className={larga ? "text-violet-400" : "text-violet-200"}
              strokeWidth={larga ? 2.5 : 1.5}
              strokeLinecap="round"
              transform={`rotate(${a} 100 100)`}
            />
          )
        })}
        {CARDINALES.map(({ letra, x, y }) => (
          <text
            key={letra}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="17"
            fontWeight="700"
            fill="currentColor"
            className={letra === "N" ? "text-violet-700" : "text-gray-400"}
          >
            {letra}
          </text>
        ))}
      </svg>
      <motion.svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full" style={{ rotate: rotacion }}>
        <path d="M100 30 L112 100 L88 100 Z" className="fill-violet-700" />
        <path d="M100 170 L112 100 L88 100 Z" className="fill-gray-300" />
        <circle cx="100" cy="100" r="9" className="fill-white stroke-violet-700" strokeWidth="3" />
      </motion.svg>
    </div>
  )
}
