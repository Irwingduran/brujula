"use client"

import type { ReactNode } from "react"
import { motion } from "framer-motion"
import { useMenosMovimiento } from "@/hooks/use-menos-movimiento"

interface RevealProps {
  children: ReactNode
  className?: string
  /** Retardo en segundos, para escalonar elementos de una misma lista. */
  delay?: number
}

/**
 * Único punto de animación de la landing.
 *
 * Centralizarlo evita repetir variantes en cada sección y permite que las
 * secciones sigan siendo componentes de servidor: sólo este envoltorio
 * necesita ejecutarse en el cliente.
 *
 * Respeta `prefers-reduced-motion`: si el usuario pidió menos movimiento, el
 * contenido se renderiza visible y estático en lugar de desplazarse.
 *
 * La preferencia se lee con `useMenosMovimiento`, que arranca igual que el
 * servidor y cambia al hidratar. Con `useReducedMotion` de Motion el primer
 * render del navegador ya era distinto al del servidor, React no corregía el
 * `opacity: 0` del HTML y, con movimiento reducido, las secciones quedaban
 * invisibles.
 */
export function Reveal({ children, className, delay = 0 }: RevealProps) {
  const prefersReducedMotion = useMenosMovimiento()

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.5, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  )
}
