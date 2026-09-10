"use client"

import { useFormStatus } from "react-dom"
import { SpinnerGap } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

interface SubmitButtonProps {
  children: React.ReactNode
  pendingLabel?: string
  className?: string
  variant?: "primary" | "ghost" | "danger"
}

/** Botón de formulario con server action: se bloquea y avisa mientras corre. */
export function SubmitButton({ children, pendingLabel, className, variant = "primary" }: SubmitButtonProps) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60",
        variant === "primary" && "bg-primary text-primary-foreground hover:bg-primary/90",
        variant === "ghost" && "border border-border bg-white text-foreground hover:bg-muted",
        variant === "danger" && "text-rose-700 hover:underline",
        className,
      )}
    >
      {pending && <SpinnerGap className="h-3.5 w-3.5 animate-spin" />}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  )
}
