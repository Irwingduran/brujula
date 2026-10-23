"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { motion } from "framer-motion"

const MotionLink = motion.create(Link)

const VARIANTES = {
  primario:
    "bg-violet-700 px-7 py-4 text-sm text-white shadow-lg shadow-violet-900/15 hover:bg-violet-800 focus-visible:outline-violet-700",
  secundario:
    "border border-gray-200 bg-white/70 px-6 py-4 text-sm text-gray-700 hover:border-gray-300 hover:text-gray-950 focus-visible:outline-violet-700",
  claro: "bg-white px-7 py-4 text-sm text-violet-800 shadow-xl focus-visible:outline-white",
  menu: "bg-primary px-4 py-2.5 text-xs text-primary-foreground shadow-sm sm:text-sm focus-visible:outline-primary",
} as const

interface BotonPrincipalProps {
  href: string
  variante?: keyof typeof VARIANTES
  className?: string
  children: ReactNode
}

/**
 * Enlace con forma de botón y respuesta física: crece un poco al pasar el
 * puntero y se hunde al presionar, con un resorte (se interrumpe y revierte
 * sin saltos). Con movimiento reducido, `MotionConfig` omite la escala.
 * El icono hijo con `group-hover` se sigue moviendo por CSS.
 */
export function BotonPrincipal({ href, variante = "primario", className = "", children }: BotonPrincipalProps) {
  return (
    <MotionLink
      href={href}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 400, damping: 22 }}
      className={`group inline-flex min-h-11 items-center justify-center gap-2 rounded-xl font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${VARIANTES[variante]} ${className}`}
    >
      {children}
    </MotionLink>
  )
}
