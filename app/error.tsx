"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import * as Sentry from "@sentry/nextjs"
import { Warning } from "@phosphor-icons/react"
import { Logo } from "@/components/shared/logo"

/**
 * Pantalla de error de cualquier ruta (reemplaza el «Application error» en
 * inglés de Next). El error se reporta a Sentry y se muestra el id del
 * evento para que quien lo vea nos lo pueda decir y lo encontremos.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const [eventoId, setEventoId] = useState<string | null>(null)

  useEffect(() => {
    setEventoId(Sentry.captureException(error))
  }, [error])

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <nav className="mx-auto flex max-w-6xl items-center px-4 py-3">
          <Logo />
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent/20">
          <Warning className="h-7 w-7 text-accent" />
        </div>
        <h1 className="mt-6 font-sans text-3xl font-bold tracking-tight text-foreground md:text-4xl">
          Algo falló de nuestro lado
        </h1>
        <p className="mt-3 text-muted-foreground">
          Ya nos llegó el aviso. Puedes intentarlo otra vez; si sigue igual, vuelve en unos minutos.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-all hover:opacity-90"
          >
            Intentar de nuevo
          </button>
          <Link
            href="/"
            className="rounded-xl border-2 border-border bg-white px-6 py-3 text-sm font-semibold text-foreground transition-all hover:border-primary/50 hover:shadow-md"
          >
            Volver al inicio
          </Link>
        </div>
        {eventoId && (
          <p className="mt-8 text-xs text-muted-foreground/70">
            Referencia: <code className="font-mono">{eventoId.slice(0, 8)}</code>
          </p>
        )}
      </main>
    </div>
  )
}
