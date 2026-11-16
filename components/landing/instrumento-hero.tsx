"use client"

import { useEffect, useRef, useState, type FocusEvent } from "react"
import {
  AnimatePresence,
  motion,
  useAnimationFrame,
  useInView,
  useMotionValue,
  useSpring,
  useTime,
  useTransform,
  type MotionValue,
} from "framer-motion"
import { Binoculars, ChatCircleDots, Compass, Pause, Play, Plus } from "@phosphor-icons/react"
import { AgujaBrujula, Caratula, Rosa } from "@/components/brujula-svg"
import { useMenosMovimiento } from "@/hooks/use-menos-movimiento"
import { HERO_INSTRUMENTO, type CasoHero } from "@/lib/landing-content"

/** Milisegundos que dura cada caso antes de pasar al siguiente. */
const DURACION = 8000

/**
 * Demo del producto en el hero. Cada caso junta las dos mitades del
 * diagnóstico con el mismo peso (lo que nos cuentas y lo que vemos por fuera),
 * la brújula las cruza y apunta a un rumbo, y sale el plan de ese caso.
 * Reglas en design-system/brujula/pages/landing.md.
 *
 * Avanza solo cada 8 s, con una barra de progreso en la pestaña del caso. Se
 * detiene con el botón de pausa, con el puntero encima, con el foco de
 * teclado dentro y fuera de pantalla (y el cuadro de animación ya se detiene
 * con la pestaña oculta). Con movimiento reducido arranca en pausa. Las
 * pestañas siguen sirviendo para saltar a un caso.
 *
 * El caso inicial se pinta completo desde el servidor: sin JavaScript se ve
 * el primer plan con la aguja ya en su rumbo.
 */
export function InstrumentoHero() {
  const casos = HERO_INSTRUMENTO.casos
  const [indice, setIndice] = useState(0)
  const caso = casos[indice]

  const ref = useRef<HTMLDivElement>(null)
  const reducir = useMenosMovimiento()
  const enVista = useInView(ref, { amount: 0.35 })
  // null = nadie ha tocado el botón: en pausa sólo si se pidió menos movimiento.
  const [pausaManual, setPausaManual] = useState<boolean | null>(null)
  const pausado = pausaManual ?? reducir
  const [encima, setEncima] = useState(false)
  const [focoTeclado, setFocoTeclado] = useState(false)
  const corriendo = !pausado && !encima && !focoTeclado && enVista

  const progreso = useMotionValue(0)
  useAnimationFrame((_, delta) => {
    if (!corriendo) return
    const siguiente = progreso.get() + delta / DURACION
    if (siguiente >= 1) {
      progreso.set(0)
      setIndice((i) => (i + 1) % casos.length)
    } else {
      progreso.set(siguiente)
    }
  })

  const elegir = (i: number) => {
    progreso.set(0)
    setIndice(i)
  }

  // Sólo el foco de teclado pausa: tras un clic el botón conserva el foco y
  // la demo parecería rota si se quedara quieta.
  const alEnfocar = (e: FocusEvent<HTMLDivElement>) => setFocoTeclado(e.target.matches(":focus-visible"))
  const alDesenfocar = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocoTeclado(false)
  }

  // Velo claro, no tarjeta: lo justo para que el texto no pelee con la carta
  // náutica del fondo, sin borde ni sombra que lo conviertan en la captura de
  // pantalla de otro producto.
  return (
    <div
      ref={ref}
      onPointerEnter={() => setEncima(true)}
      onPointerLeave={() => setEncima(false)}
      onFocus={alEnfocar}
      onBlur={alDesenfocar}
      className="relative rounded-3xl bg-white/55 p-5 backdrop-blur-[3px] sm:p-6 lg:p-7"
    >
      {/* Pestañas de los casos, con su progreso, y el control de pausa. */}
      <div className="flex items-center gap-1.5 border-b border-gray-200/70 pb-2 sm:gap-2">
        <div role="group" aria-label="Ejemplos" className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto sm:gap-1">
          {casos.map((c, i) => (
            <Pestana key={c.id} caso={c} activa={i === indice} progreso={progreso} onElegir={() => elegir(i)} />
          ))}
        </div>
        <BotonPausa pausado={pausado} onCambiar={() => setPausaManual(!pausado)} />
      </div>

      {/* Una columna, de arriba abajo: lo que nos cuentas y lo que vemos →
          la brújula cruza y da el rumbo → el plan. Sin tarjeta alrededor: el
          instrumento vive en la página, al lado de la promesa, y no como la
          captura de pantalla de otro producto. */}
      <div className="grid gap-5 pt-5 sm:gap-6">
        {/* 1 · Las dos mitades: adentro y afuera, con el mismo peso. */}
        <div>
          <AnimatePresence mode="wait" initial={false}>
            <Fuentes key={caso.id} caso={caso} />
          </AnimatePresence>
        </div>

        {/* 2 · La brújula las cruza y da el rumbo. */}
        <div className="flex items-center gap-5 border-y border-gray-200/70 py-4">
          <Aguja angulo={caso.angulo} />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-gray-500">{HERO_INSTRUMENTO.rumboLabel}</p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={caso.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="mt-0.5 text-base font-bold tracking-tight text-violet-800"
              >
                {caso.rumbo}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>

        {/* 3 · El plan de ese caso. */}
        <div className="flex flex-col">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-600">
            <Compass className="h-4 w-4 text-violet-700" weight="fill" aria-hidden="true" />
            {HERO_INSTRUMENTO.planLabel}
          </p>

          {/* Mientras avanza solo no se anuncia: interrumpiría cada 8 s. */}
          <div aria-live={corriendo ? "off" : "polite"} className="mt-3 min-h-[13rem]">
            <AnimatePresence mode="wait" initial={false}>
              <Plan key={caso.id} caso={caso} />
            </AnimatePresence>
          </div>

          <p className="mt-4 border-t border-gray-200/70 pt-3 text-xs text-gray-500">{HERO_INSTRUMENTO.disclaimer}</p>
        </div>
      </div>
    </div>
  )
}

function Pestana({
  caso,
  activa,
  progreso,
  onElegir,
}: {
  caso: CasoHero
  activa: boolean
  progreso: MotionValue<number>
  onElegir: () => void
}) {
  return (
    <motion.button
      type="button"
      onClick={onElegir}
      aria-pressed={activa}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 400, damping: 24 }}
      className={`relative min-h-11 flex-1 rounded-xl px-1.5 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 sm:flex-none sm:px-4 sm:text-sm ${
        activa ? "text-violet-900" : "text-gray-500 hover:bg-gray-50 hover:text-gray-900"
      }`}
    >
      {/* El fondo de la pestaña activa se desliza entre pestañas (layoutId). */}
      {activa && (
        <motion.span
          layoutId="instrumento-pestana"
          className="absolute inset-0 rounded-xl bg-violet-50"
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
          aria-hidden="true"
        />
      )}
      <span className="relative">{caso.tema}</span>
      {/* Cuánto falta para el siguiente caso. */}
      {activa && (
        <span aria-hidden="true" className="absolute inset-x-2 bottom-1.5 h-0.5 overflow-hidden rounded-full bg-violet-100">
          <motion.span className="block h-full origin-left rounded-full bg-violet-600" style={{ scaleX: progreso }} />
        </span>
      )}
    </motion.button>
  )
}

function BotonPausa({ pausado, onCambiar }: { pausado: boolean; onCambiar: () => void }) {
  const etiqueta = pausado ? HERO_INSTRUMENTO.reanudar : HERO_INSTRUMENTO.pausar
  return (
    <motion.button
      type="button"
      onClick={onCambiar}
      aria-label={etiqueta}
      title={etiqueta}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.94 }}
      transition={{ type: "spring", stiffness: 400, damping: 22 }}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-500 hover:bg-gray-50 hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={pausado ? "play" : "pause"}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.15 }}
          className="flex"
        >
          {pausado ? (
            <Play className="h-4 w-4" weight="fill" aria-hidden="true" />
          ) : (
            <Pause className="h-4 w-4" weight="fill" aria-hidden="true" />
          )}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  )
}

const PIEZA = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] } },
} as const

const ESCALONADO = { visible: { transition: { staggerChildren: 0.05 } } }
const SALIDA = { opacity: 0, transition: { duration: 0.12 } }

/** Lo que nos cuentas y lo que vemos por fuera, unidos por un "+". */
function Fuentes({ caso }: { caso: CasoHero }) {
  return (
    <motion.div initial="hidden" animate="visible" exit={SALIDA} variants={ESCALONADO}>
      <motion.div variants={PIEZA}>
        <Etiqueta Icon={ChatCircleDots}>{HERO_INSTRUMENTO.dentroLabel}</Etiqueta>
        <blockquote className="mt-2 rounded-2xl rounded-tl-sm bg-gray-100 px-4 py-3 text-base leading-snug text-gray-800">
          «{caso.dentro}»
        </blockquote>
      </motion.div>

      <motion.div variants={PIEZA} className="my-3 flex justify-center" aria-hidden="true">
        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-violet-200 bg-white text-violet-700">
          <Plus className="h-3.5 w-3.5" weight="bold" />
        </span>
      </motion.div>

      <motion.div variants={PIEZA}>
        <Etiqueta Icon={Binoculars}>{HERO_INSTRUMENTO.fueraLabel}</Etiqueta>
        <p className="mt-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base font-medium leading-snug text-gray-900">
          {caso.fuera}
        </p>
      </motion.div>
    </motion.div>
  )
}

function Etiqueta({ Icon, children }: { Icon: typeof Compass; children: string }) {
  return (
    <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-600">
      <Icon className="h-4 w-4 text-violet-700" weight="fill" aria-hidden="true" />
      {children}
    </p>
  )
}

/** Primero, después y todavía no del caso; entra escalonado. */
function Plan({ caso }: { caso: CasoHero }) {
  return (
    <motion.ol initial="hidden" animate="visible" exit={SALIDA} variants={ESCALONADO} className="space-y-3">
      <motion.li variants={PIEZA} className="flex items-start gap-3">
        <Horizonte className="bg-violet-700 text-white">Primero</Horizonte>
        <p className="text-base leading-snug text-gray-900">{caso.primero}</p>
      </motion.li>
      <motion.li variants={PIEZA} className="flex items-start gap-3">
        <Horizonte className="bg-violet-100 text-violet-800">Después</Horizonte>
        <p className="text-base leading-snug text-gray-800">{caso.despues}</p>
      </motion.li>
      <motion.li variants={PIEZA} className="flex items-start gap-3">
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

/**
 * La misma brújula del fondo (components/brujula-svg.tsx), en plano: carátula
 * sin números (a este tamaño serían ruido), rosa de los vientos con letras
 * más grandes y la aguja hacia `angulo`. El giro es un resorte con poco
 * amortiguamiento (pasa un poco y regresa, como una aguja real) y encima un
 * temblor de ±1.2° que nunca se detiene. Con movimiento reducido, ni rebote
 * ni temblor.
 */
function Aguja({ angulo }: { angulo: number }) {
  const reducir = useMenosMovimiento()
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
    <div
      aria-hidden="true"
      className="relative h-28 w-28 shrink-0 rounded-full bg-white/70 shadow-md shadow-violet-950/10 sm:h-32 sm:w-32"
    >
      <div className="absolute inset-0">
        <Caratula paso={10} numeros={false} />
      </div>
      <div className="absolute inset-0">
        <Rosa tamLetra={30} />
      </div>
      <motion.div className="absolute inset-0" style={{ rotate: rotacion }}>
        <AgujaBrujula />
      </motion.div>
    </div>
  )
}
