"use client"

import type { ReactNode } from "react"
import { motion, useReducedMotion } from "framer-motion"

interface TachadoProps {
  children: ReactNode
  /** Retardo en segundos, para escalonar los renglones de una lista. */
  delay?: number
}

/**
 * Texto tachado cuya raya se dibuja de izquierda a derecha al entrar en
 * pantalla: el gesto de descartar un consejo, hecho una sola vez.
 *
 * La raya es un fondo (no `text-decoration`) para poder animar su ancho, y
 * `box-decoration-break: clone` la repite en cada renglón cuando el texto se
 * parte. Va dentro de `<s>` para conservar la semántica de "esto ya no".
 *
 * El servidor no conoce la preferencia de movimiento reducido y pinta la raya
 * vacía; al hidratar, con esa preferencia, se completa sin transición.
 */
export function Tachado({ children, delay = 0 }: TachadoProps) {
  const reducir = useReducedMotion() ?? false

  return (
    <s className="no-underline">
      <motion.span
        className="bg-no-repeat [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
        style={{
          // Blanca: sobre el violeta tinta de "Todavía no" se lee limpia, sin rojo.
          backgroundImage: "linear-gradient(#ffffff, #ffffff)",
          backgroundPosition: "0 58%",
        }}
        initial={{ backgroundSize: "0% 0.07em" }}
        whileInView={{ backgroundSize: "100% 0.07em" }}
        viewport={{ once: true, amount: 0.8 }}
        transition={reducir ? { duration: 0 } : { delay, duration: 0.6, ease: [0.65, 0, 0.35, 1] }}
      >
        {children}
      </motion.span>
    </s>
  )
}
