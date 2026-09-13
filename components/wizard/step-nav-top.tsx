"use client"

import { motion } from "framer-motion"
import { ArrowLeft, ArrowRight, SpinnerGap } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

interface StepNavTopProps {
  onBack?: () => void
  onNext: () => void
  nextLabel?: string
  busy?: boolean
}

/**
 * Navegación discreta al inicio de cada paso: la misma acción que los
 * botones grandes del final, para quien ya sabe a dónde va y no quiere
 * bajar hasta el fondo. Sin `onBack` (paso 1) sólo muestra "Continuar".
 */
export function StepNavTop({ onBack, onNext, nextLabel = "Continuar", busy = false }: StepNavTopProps) {
  return (
    <div className={cn("flex items-center", onBack ? "justify-between" : "justify-end")}>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="group flex items-center gap-1.5 p-2 -m-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          Atrás
        </button>
      )}
      <motion.button
        type="button"
        onClick={onNext}
        disabled={busy}
        whileTap={{ scale: busy ? 1 : 0.97 }}
        className="group flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-2.5 text-sm font-semibold text-primary transition-all hover:border-primary/50 hover:shadow-sm disabled:opacity-70"
      >
        {busy ? (
          <>
            <SpinnerGap className="h-4 w-4 animate-spin" />
            Analizando...
          </>
        ) : (
          <>
            {nextLabel}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </>
        )}
      </motion.button>
    </div>
  )
}

/**
 * Si se pulsó "Continuar" desde arriba y la validación falló, el error quedó
 * fuera de la vista. Lleva al primer mensaje de error una vez que React lo pintó.
 */
export function scrollToFirstError() {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>("p.text-destructive")
    el?.scrollIntoView({ behavior: "smooth", block: "center" })
  })
}
