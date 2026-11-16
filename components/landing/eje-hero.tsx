"use client"

import { motion } from "framer-motion"
import { AgujaBrujula } from "@/components/brujula-svg"
import { useMenosMovimiento } from "@/hooks/use-menos-movimiento"

/**
 * El eje del titular: la línea que parte la promesa en sus dos mitades.
 *
 * Arriba queda lo que sí va primero; abajo, lo que todavía no. Entre las dos,
 * la aguja de la brújula del sitio, que al cargar viene del sur y se asienta
 * en el norte con un resorte largo. Es la promesa entera contada sin una sola
 * palabra de más: de todo lo que podrías hacer, esto es lo que apunta.
 *
 * El titular se lee igual sin JavaScript y con movimiento reducido: la aguja
 * ya está en el norte y lo único que se pierde es el viaje. Nada de lo que
 * dice la página depende de esta animación.
 */
export function EjeHero() {
  const reducir = useMenosMovimiento()

  return (
    <span aria-hidden="true" className="-my-2 flex items-center gap-3 sm:-my-3 sm:gap-4">
      <motion.span
        className="-ml-2 block h-20 w-20 shrink-0 sm:-ml-3 sm:h-28 sm:w-28"
        initial={reducir ? false : { rotate: 168 }}
        animate={{ rotate: 0 }}
        transition={{ type: "spring", stiffness: 18, damping: 11, mass: 1.1, delay: 0.5 }}
      >
        <AgujaBrujula />
      </motion.span>

      {/* La línea del horizonte: nace en la aguja y se desvanece hacia el margen.
          Sin letras N y S: la aguja y las dos mitades del titular ya lo dicen. */}
      <span className="h-px flex-1 bg-gradient-to-r from-violet-400/70 via-violet-200/60 to-transparent" />
    </span>
  )
}
