import type { ReactNode } from "react"
import { ArrowSquareOut } from "@phosphor-icons/react/dist/ssr"

/**
 * Enlace al aviso desde donde se piden datos (FORM-010). Abre en otra pestaña:
 * el wizard sólo guarda el borrador al cambiar de paso, así que salir de la
 * página perdería lo que la persona lleva escrito.
 */
export function AvisoPrivacidadLink({ children = "Aviso de privacidad" }: { children?: ReactNode }) {
  return (
    <a
      href="/privacidad"
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
    >
      {children}
      <ArrowSquareOut className="ml-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
      <span className="sr-only"> (se abre en otra pestaña)</span>
    </a>
  )
}
