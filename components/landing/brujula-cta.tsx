"use client"

import { motion } from "framer-motion"
import { AgujaBrujula, Caratula, Rosa } from "@/components/brujula-svg"
import { useMenosMovimiento } from "@/hooks/use-menos-movimiento"

/** Hacia dónde termina la aguja: abajo a la izquierda, donde queda el botón en móvil y en escritorio. */
const HACIA_EL_BOTON = -138

/**
 * La brújula del sitio en el cierre de la landing. La aguja empieza al norte
 * y, al entrar en pantalla, gira con un resorte que pasa un poco y regresa
 * hasta apuntar al botón: el último gesto de la página es la brújula
 * señalando la acción. Con movimiento reducido ya apunta al botón, sin giro.
 * Sin JavaScript se ve al norte, completa. Es decorativa (`aria-hidden`).
 */
export function BrujulaCta() {
  const reducir = useMenosMovimiento()

  return (
    <div aria-hidden="true" className="relative aspect-square w-full">
      <div className="absolute inset-0 rounded-full shadow-2xl shadow-black/40">
        <Caratula paso={5} numeros={false} />
      </div>
      <div className="absolute inset-0">
        <Rosa tamLetra={30} />
      </div>
      <motion.div
        className="absolute inset-0"
        initial={{ rotate: reducir ? HACIA_EL_BOTON : 0 }}
        whileInView={{ rotate: HACIA_EL_BOTON }}
        viewport={{ once: true, amount: 0.3 }}
        transition={reducir ? { duration: 0 } : { type: "spring", stiffness: 55, damping: 8, delay: 0.35 }}
      >
        <AgujaBrujula />
      </motion.div>
    </div>
  )
}
