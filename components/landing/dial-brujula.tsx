"use client"

import { useEffect } from "react"
import { motion, useMotionValue, useReducedMotion, useSpring, useTime, useTransform } from "framer-motion"

/** Marcas del aro: una cada 5°, más largas en los puntos cardinales e intermedios. */
const MARCAS = Array.from({ length: 72 }, (_, i) => i * 5)
const CARDINALES = [
  { letra: "N", angulo: 0 },
  { letra: "E", angulo: 90 },
  { letra: "S", angulo: 180 },
  { letra: "O", angulo: 270 },
]

/**
 * Carátula de brújula detrás de la ilustración del hero: el detalle que sólo
 * tiene Brújula. Es el único elemento del hero con movimiento continuo: gira
 * una vuelta cada tres minutos y, con puntero fino, se inclina un poco hacia
 * él. Con movimiento reducido se queda quieta. Es decorativa (`aria-hidden`).
 */
export function DialBrujula({ className }: { className?: string }) {
  const reducir = useReducedMotion() ?? false

  const tiempo = useTime()
  const giro = useTransform(tiempo, (t) => (reducir ? 0 : (t / 180000) * 360))

  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const inclinaY = useSpring(rawX, { stiffness: 50, damping: 20 })
  const inclinaX = useSpring(rawY, { stiffness: 50, damping: 20 })

  useEffect(() => {
    if (reducir || !window.matchMedia("(pointer: fine)").matches) return
    const mover = (e: PointerEvent) => {
      rawX.set((e.clientX / window.innerWidth - 0.5) * 16)
      rawY.set((e.clientY / window.innerHeight - 0.5) * -16)
    }
    window.addEventListener("pointermove", mover, { passive: true })
    return () => window.removeEventListener("pointermove", mover)
  }, [reducir, rawX, rawY])

  return (
    <div aria-hidden="true" className={className} style={{ perspective: 900 }}>
      <motion.div className="h-full w-full" style={{ rotateX: inclinaX, rotateY: inclinaY }}>
        <motion.svg viewBox="0 0 200 200" className="h-full w-full text-violet-200" style={{ rotate: giro }}>
          <circle cx="100" cy="100" r="98" fill="none" stroke="currentColor" strokeOpacity=".5" />
          <circle cx="100" cy="100" r="78" fill="none" stroke="currentColor" strokeOpacity=".35" strokeDasharray="2 4" />
          {MARCAS.map((a) => {
            const larga = a % 45 === 0
            return (
              <line
                key={a}
                x1="100"
                y1="3"
                x2="100"
                y2={larga ? 13 : 8}
                stroke="currentColor"
                strokeOpacity={larga ? 0.9 : 0.45}
                strokeWidth={larga ? 1.4 : 0.8}
                transform={`rotate(${a} 100 100)`}
              />
            )
          })}
          {CARDINALES.map(({ letra, angulo }) => (
            <text
              key={letra}
              x="100"
              y="27"
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill="currentColor"
              className={letra === "N" ? "text-violet-500" : "text-violet-300"}
              transform={`rotate(${angulo} 100 100)`}
            >
              {letra}
            </text>
          ))}
        </motion.svg>
      </motion.div>
    </div>
  )
}
