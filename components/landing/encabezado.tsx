"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { motion, useMotionValueEvent, useScroll, useSpring } from "framer-motion"
import { ArrowRight } from "@phosphor-icons/react"
import { DIAGNOSTIC_PATH } from "@/lib/landing-content"
import { BotonPrincipal } from "./boton-principal"

/** Píxeles de scroll a partir de los que el menú se vuelve barra flotante. */
const UMBRAL = 24

/**
 * Menú de la landing. Arriba no tiene barra: el logo y el botón quedan sobre
 * el hero, sin raya ni fondo. Al bajar aparece una barra flotante de cristal
 * casi opaco (el contenido ya no se transparenta), separada de los bordes, con
 * una línea violeta en la base que avanza con la página: el rumbo recorrido.
 *
 * La barra es una placa detrás del contenido que sólo cambia opacidad y
 * escala; el logo y el botón no se mueven. Ocupa 4rem igual que antes (el
 * hero descuenta esa altura) y va en el flujo, así que no tapa la primera
 * sección. Sin JavaScript se queda en el estado de arriba, que es legible.
 */
export function Encabezado() {
  const [flotando, setFlotando] = useState(false)
  const { scrollY, scrollYProgress } = useScroll()
  const progreso = useSpring(scrollYProgress, { stiffness: 120, damping: 30 })

  useMotionValueEvent(scrollY, "change", (y) => setFlotando(y > UMBRAL))
  // Si la página se abre ya desplazada (recarga a media página), arranca flotando.
  useEffect(() => {
    const id = requestAnimationFrame(() => setFlotando(window.scrollY > UMBRAL))
    return () => cancelAnimationFrame(id)
  }, [])

  return (
    <header className="sticky top-0 z-50 px-2 pt-2 sm:px-4">
      <div className="relative mx-auto max-w-6xl">
        <motion.div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden rounded-2xl border border-gray-200/80 bg-white/[0.97] shadow-lg shadow-violet-950/[0.06] backdrop-blur-xl"
          initial={false}
          animate={{ opacity: flotando ? 1 : 0, scale: flotando ? 1 : 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <motion.span
            className="absolute inset-x-4 bottom-0 block h-0.5 origin-left rounded-full bg-violet-600"
            style={{ scaleX: progreso }}
          />
        </motion.div>

        <nav className="relative flex h-14 items-center justify-between gap-3 pl-3 pr-1.5 sm:pl-4" aria-label="Principal">
          <Link
            href="/"
            aria-label="Brújula, ir al inicio"
            className="flex min-h-11 items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-700"
          >
            <Image src="/logo.svg" alt="" width={200} height={54} priority className="h-7 w-auto sm:h-8" />
          </Link>
          <BotonPrincipal href={DIAGNOSTIC_PATH} variante="menu" className="gap-1.5">
            {/* Mismo texto que los demás botones; en móvil se recorta para caber junto al logo. */}
            {/* Un solo nodo de texto: el botón es flex con `gap` y separaría cada pedazo. */}
            <span>
              Empezar<span className="hidden sm:inline"> mi diagnóstico</span> gratis
            </span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </BotonPrincipal>
        </nav>
      </div>
    </header>
  )
}
