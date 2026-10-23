"use client"

import { MotionConfig } from "framer-motion"

/**
 * Configuración de Motion para todo el sitio: con `reducedMotion="user"`, si
 * el sistema pide menos movimiento, Motion omite las transformaciones (escala,
 * desplazamiento, giro) y deja sólo los cambios de opacidad.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>
}
