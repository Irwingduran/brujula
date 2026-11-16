"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { motion, useMotionValueEvent, useScroll } from "framer-motion"
import { ArrowRight } from "@phosphor-icons/react"
import { DIAGNOSTIC_PATH } from "@/lib/landing-content"
import { BotonPrincipal } from "./boton-principal"

/** Píxeles de scroll a partir de los que aparece la barra. */
const UMBRAL = 24

/**
 * Menú de la landing. Arriba no tiene barra: el logo y el botón quedan sobre
 * el hero, sin raya ni fondo. Al bajar aparece una barra blanca sólida de
 * borde a borde (sin huecos por donde se asome el contenido), separada del
 * contenido por una sombra suave. Sin línea de progreso: al hacer scroll el
 * menú no se mueve.
 *
 * El logo y el botón usan el mismo ancho y relleno que las secciones
 * (`px-5 sm:px-6` por fuera de `max-w-6xl`), así que alinean con el título. La
 * barra es una placa detrás que sólo cambia de opacidad; el menú mide 4rem
 * (el hero descuenta esa altura) y va en el flujo, sin tapar la primera
 * sección. Sin JavaScript se queda en el estado de arriba, que es legible.
 */
export function Encabezado() {
  const [desplazado, setDesplazado] = useState(false)
  const { scrollY } = useScroll()

  useMotionValueEvent(scrollY, "change", (y) => setDesplazado(y > UMBRAL))
  // Si la página se abre ya desplazada (recarga a media página), arranca con barra.
  useEffect(() => {
    const id = requestAnimationFrame(() => setDesplazado(window.scrollY > UMBRAL))
    return () => cancelAnimationFrame(id)
  }, [])

  return (
    <header className="sticky top-0 z-50">
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-white shadow-[0_1px_0_rgb(0_0_0/0.04),0_8px_24px_-16px_rgb(46_16_101/0.25)]"
        initial={false}
        animate={{ opacity: desplazado ? 1 : 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      />

      {/* Relleno por fuera del ancho máximo, igual que las secciones: el logo alinea con el título. */}
      <div className="relative px-5 sm:px-6">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3" aria-label="Principal">
          <Link
            href="/"
            aria-label="Brújula, ir al inicio"
            className="-ml-1 flex min-h-11 items-center rounded-lg px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
          >
            <Image src="/logo.svg" alt="" width={200} height={54} priority className="h-7 w-auto sm:h-8" />
          </Link>
          {/* Único enlace del menú: el catálogo. Se oculta en móvil, donde el
              espacio es del botón; ahí se llega por el pie o por la landing. */}
          <Link
            href="/soluciones"
            className="ml-auto mr-1 hidden min-h-11 items-center rounded-lg px-3 text-sm font-medium text-gray-700 transition-colors hover:text-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 sm:inline-flex"
          >
            Soluciones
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
