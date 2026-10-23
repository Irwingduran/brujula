"use client"

import type { ReactNode } from "react"
import type { Icon } from "@phosphor-icons/react"
import { Binoculars, ChatCircleDots, Compass, MagnifyingGlass, Plus, XCircle } from "@phosphor-icons/react/dist/ssr"
import { motion, useReducedMotion, type Variants } from "framer-motion"
import { HERO_SECUENCIA } from "@/lib/landing-content"

/**
 * Ilustración del hero: el producto completo como convergencia. Arriba, dos
 * tarjetas con el mismo peso (lo que nos cuentas tú y lo que vemos por
 * fuera); abajo, la tarjeta grande del plan donde las dos se cruzan. La
 * forma en Y evita lo que hacía la cadena lineal: leer el primer eslabón
 * como si fuera el producto.
 *
 * La animación cuenta esa misma historia en orden, una sola vez: entran las
 * dos fuentes (y en la búsqueda aparece el hueco donde deberías estar), se
 * suman con el "+", las líneas bajan hasta el cruce y de ahí sale el plan,
 * paso por paso. Cada pieza recibe su retardo con `custom`, todas cuelgan de
 * un solo disparador `whileInView`. Con movimiento reducido se muestra completa
 * de golpe (ver `variantes`).
 *
 * Desde `sm` las fuentes van lado a lado unidas por un "+" y dos líneas que
 * convergen; en móvil se apilan con el "+" entre ellas y la línea recta.
 */

/** Curva de salida suave; la misma para todo lo que entra deslizándose. */
const SALIDA = [0.16, 1, 0.3, 1] as const

/** Retardos en segundos de cada momento de la secuencia. */
const T = {
  dentro: 0.15,
  fuera: 0.35,
  hueco: 0.8,
  mas: 0.65,
  lineas: 1.0,
  cruce: 1.5,
  bajada: 1.7,
  plan: 1.85,
  pasos: 2.05,
} as const

/**
 * Variantes de la secuencia. Con movimiento reducido todo se resuelve sin
 * duración ni retardo: el servidor no conoce esa preferencia y pinta el
 * estado oculto, así que al hidratar hay que mostrarlo de golpe en lugar de
 * reproducir la secuencia como un desvanecido largo.
 */
function variantes(reducir: boolean) {
  const sinMovimiento = { duration: 0, delay: 0 }

  const aparece: Variants = {
    hidden: { opacity: 0, y: 16 },
    visible: (delay: number) => ({
      opacity: 1,
      y: 0,
      transition: reducir ? sinMovimiento : { delay, duration: 0.55, ease: SALIDA },
    }),
  }

  const brota: Variants = {
    hidden: { opacity: 0, scale: 0.6 },
    visible: (delay: number) => ({
      opacity: 1,
      scale: 1,
      transition: reducir ? sinMovimiento : { delay, type: "spring", stiffness: 320, damping: 18 },
    }),
  }

  /** Revela una línea de arriba hacia abajo sin deformar la punteada. */
  const traza: Variants = {
    hidden: { clipPath: "inset(0 0 100% 0)" },
    visible: (delay: number) => ({
      clipPath: "inset(0 0 0% 0)",
      transition: reducir ? sinMovimiento : { delay, duration: 0.5, ease: "easeInOut" },
    }),
  }

  return { aparece, brota, traza }
}

type Secuencia = ReturnType<typeof variantes>

export function HeroSecuencia() {
  const { dentro, fuera, plan } = HERO_SECUENCIA
  const reducir = useReducedMotion() ?? false
  const v = variantes(reducir)
  const { aparece, brota, traza } = v

  return (
    <motion.div
      className="relative mx-auto w-full max-w-[460px]"
      initial="hidden"
      whileInView="visible"
      // Arranca en cuanto asoma: en móvil empieza bajo el pliegue y esperar a
      // que se viera un tercio dejaba un hueco vacío al final de la pantalla.
      viewport={{ once: true, amount: "some" }}
    >
      <div className="relative grid gap-3 sm:grid-cols-2 sm:gap-5">
        <motion.div variants={aparece} custom={T.dentro} className="h-full">
          <div className="h-full rounded-2xl border border-gray-200 bg-white p-4 shadow-lg shadow-violet-950/5">
            <Encabezado Icon={ChatCircleDots}>{dentro.label}</Encabezado>
            <div className="mt-3 space-y-2">
              {dentro.citas.map((cita) => (
                <blockquote
                  key={cita}
                  className="rounded-xl rounded-tl-sm bg-gray-100 px-3 py-2 text-xs leading-snug text-gray-700"
                >
                  «{cita}»
                </blockquote>
              ))}
            </div>
            <p className="mt-2.5 text-[11px] text-gray-500">{dentro.nota}</p>
          </div>
        </motion.div>

        {/* En móvil las tarjetas se apilan: el "+" va entre ellas. */}
        <MasBadge v={v} className="-my-0.5 mx-auto flex sm:hidden" />

        <motion.div variants={aparece} custom={T.fuera} className="h-full">
          <div className="h-full rounded-2xl border border-gray-200 bg-white p-4 shadow-lg shadow-violet-950/5">
            <Encabezado Icon={Binoculars}>{fuera.label}</Encabezado>

            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] text-gray-500">
              <MagnifyingGlass className="h-3 w-3 shrink-0 text-violet-700" weight="bold" aria-hidden="true" />
              <span>
                {fuera.busqueda.texto}{" "}
                <span className="font-semibold text-gray-950">{fuera.busqueda.resaltado}</span>
              </span>
            </p>

            {/* Resultados: otros aparecen, tu lugar queda vacío. */}
            <div className="mt-2 space-y-1.5" aria-hidden="true">
              <div className="rounded-lg border border-gray-100 bg-gray-50/70 px-3 py-1.5">
                <div className="h-1.5 w-20 rounded-full bg-gray-200" />
                <div className="mt-1 h-1.5 w-12 rounded-full bg-gray-100" />
              </div>
              <motion.div
                variants={brota}
                custom={T.hueco}
                className="rounded-lg border-2 border-dashed border-rose-300 bg-rose-50/60 px-3 py-1 text-center text-[11px] font-bold text-rose-500"
              >
                {fuera.hueco}
              </motion.div>
            </div>

            <motion.p
              variants={aparece}
              custom={T.hueco + 0.1}
              className="mt-2.5 flex items-start gap-1.5 text-xs font-bold text-gray-950"
            >
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" weight="fill" aria-hidden="true" />
              {fuera.veredicto}
            </motion.p>
          </div>
        </motion.div>

        {/* Desde sm el "+" flota entre las dos columnas. */}
        <MasBadge v={v} className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 sm:flex" />
      </div>

      {/* Las dos fuentes convergen en el plan. */}
      <div className="flex flex-col items-center">
        <motion.svg
          variants={traza}
          custom={T.lineas}
          className="hidden h-9 w-3/4 sm:block"
          viewBox="0 0 100 36"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M17 0 C17 24, 50 12, 50 36"
            stroke="#C4B5FD"
            strokeWidth="2"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M83 0 C83 24, 50 12, 50 36"
            stroke="#C4B5FD"
            strokeWidth="2"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
        </motion.svg>
        <motion.div
          variants={traza}
          custom={T.lineas}
          aria-hidden="true"
          className="h-8 w-0 border-l-2 border-dashed border-violet-300 sm:hidden"
        />

        <motion.p
          variants={brota}
          custom={T.cruce}
          className="flex items-center gap-1.5 rounded-full bg-violet-700 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-md shadow-violet-900/20"
        >
          <Compass className="h-3.5 w-3.5 shrink-0" weight="fill" aria-hidden="true" />
          {HERO_SECUENCIA.cruce}
        </motion.p>

        <motion.div
          variants={traza}
          custom={T.bajada}
          aria-hidden="true"
          className="h-5 w-0 border-l-2 border-dashed border-violet-300"
        />
      </div>

      <motion.div
        variants={aparece}
        custom={T.plan}
        className="overflow-hidden rounded-2xl border border-gray-200 border-l-4 border-l-violet-700 bg-white shadow-xl shadow-violet-950/5"
      >
        <div className="p-5 sm:p-6">
          <Encabezado Icon={Compass}>{plan.label}</Encabezado>

          <ul className="mt-4 space-y-3">
            {plan.pasos.map((paso, i) => (
              <Paso v={v} key={paso.horizonte} delay={T.pasos + i * 0.15}>
                <Horizonte className={i === 0 ? "bg-violet-700 text-white" : "bg-violet-100 text-violet-700"}>
                  {paso.horizonte}
                </Horizonte>
                <p className="text-sm leading-snug text-gray-800">{paso.texto}</p>
              </Paso>
            ))}
            <Paso v={v} delay={T.pasos + plan.pasos.length * 0.15}>
              <Horizonte className="bg-rose-50 text-rose-600">{plan.no.horizonte}</Horizonte>
              <p className="text-sm leading-snug text-gray-500">
                <s className="text-gray-400">{plan.no.tachado}</s>: {plan.no.resto}
              </p>
            </Paso>
          </ul>
        </div>

        <p className="border-t border-gray-100 px-5 py-2.5 text-[11px] text-gray-400 sm:px-6">
          {HERO_SECUENCIA.disclaimer}
        </p>
      </motion.div>
    </motion.div>
  )
}

/** Renglón del plan: entra después de la tarjeta, uno tras otro. */
function Paso({ v, delay, children }: { v: Secuencia; delay: number; children: ReactNode }) {
  return (
    <motion.li variants={v.aparece} custom={delay} className="flex items-start gap-3">
      {children}
    </motion.li>
  )
}

/** Encabezado de tarjeta: icono + etiqueta, como los bloques del resultado real. */
function Encabezado({ Icon, children }: { Icon: Icon; children: string }) {
  return (
    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-violet-700">
      <Icon className="h-4 w-4 shrink-0" weight="fill" aria-hidden="true" />
      {children}
    </p>
  )
}

/** Chip de horizonte del plan (Primero / Después / Todavía no). */
function Horizonte({ className, children }: { className: string; children: string }) {
  return (
    <span
      className={`inline-flex w-20 shrink-0 items-center justify-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${className}`}
    >
      {children}
    </span>
  )
}

/** El "+" entre las dos fuentes: se suman, ninguna va primero. Brota cuando ya están las dos. */
function MasBadge({ v, className }: { v: Secuencia; className: string }) {
  return (
    <motion.span
      variants={v.brota}
      custom={T.mas}
      aria-hidden="true"
      className={`z-10 h-7 w-7 items-center justify-center rounded-full border border-violet-200 bg-white text-violet-700 shadow-sm ${className}`}
    >
      <Plus className="h-3.5 w-3.5" weight="bold" />
    </motion.span>
  )
}
