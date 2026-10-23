"use client"

import { useEffect, useRef, type ReactNode } from "react"

/**
 * Pausa las animaciones CSS de su contenido (`.hero-entra`, `.hero-brota`,
 * `.hero-traza`) mientras no esté en pantalla, y las suelta al entrar. Sirve
 * para que en móvil la secuencia del hero no ocurra bajo el pliegue sin que
 * nadie la vea.
 *
 * Sin JavaScript nunca pausa: las animaciones corren solas y el contenido
 * termina visible. La pausa se pone al hidratar, así que los retardos de lo
 * que envuelve deben empezar después de la entrada del texto.
 */
export function EnVista({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (el.getBoundingClientRect().top < window.innerHeight * 0.85) return

    el.dataset.espera = ""
    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (!entrada.isIntersecting) return
        delete el.dataset.espera
        observador.disconnect()
      },
      { threshold: 0.15 },
    )
    observador.observe(el)
    return () => observador.disconnect()
  }, [])

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}
