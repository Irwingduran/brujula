"use client"

import { useCallback, useEffect, useState } from "react"
import { ArrowSquareOut, CaretLeft, CaretRight } from "@phosphor-icons/react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { CapturaSubida } from "@/lib/visitas/agente-resultado"

/**
 * Visor de capturas del agente. Se usa de dos maneras en el detalle de la
 * visita:
 *
 * - Galería (por omisión): la rejilla de miniaturas y, al abrir una, el visor
 *   con flechas para recorrerlas todas sin salir de la página.
 * - Enlace (`comoEnlace`): el enlace "captura" de la fila de un criterio, que
 *   abre esa sola imagen. Sin flechas ni contador, porque no hay dónde ir.
 *
 * Se queda con `<img>` a propósito: las URL de Blob no están en
 * `remotePatterns`, así que `next/image` no las puede optimizar.
 */

/**
 * Lo único que el visor necesita de una captura; `CapturaSubida` encaja sola.
 * `titulo` es el nombre legible del criterio, que lo pone quien renderiza
 * (el ID crudo se queda a la vista aparte, porque el agente reporta con él).
 */
export type CapturaVista = Pick<CapturaSubida, "criterio" | "url" | "nombre"> & { titulo?: string | null }

const etiquetaDe = (c: CapturaVista) => c.titulo ?? c.criterio ?? "sin criterio"

export function VisorCapturas({
  capturas,
  comoEnlace = false,
  etiqueta = "captura",
}: {
  capturas: CapturaVista[]
  comoEnlace?: boolean
  etiqueta?: string
}) {
  const [abierta, setAbierta] = useState<number | null>(null)
  const total = capturas.length
  const navegable = !comoEnlace && total > 1

  const mover = useCallback(
    (paso: number) => setAbierta((i) => (i === null ? null : (i + paso + total) % total)),
    [total],
  )

  useEffect(() => {
    if (abierta === null || !navegable) return
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") mover(-1)
      if (e.key === "ArrowRight") mover(1)
    }
    window.addEventListener("keydown", alTeclear)
    return () => window.removeEventListener("keydown", alTeclear)
  }, [abierta, navegable, mover])

  if (total === 0) return null
  const actual = abierta === null ? null : capturas[abierta]

  return (
    <>
      {comoEnlace ? (
        <button type="button" onClick={() => setAbierta(0)} className="mt-0.5 inline-block text-primary hover:underline">
          {etiqueta}
        </button>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {capturas.map((c, i) => (
            <button
              key={c.url}
              type="button"
              onClick={() => setAbierta(i)}
              title={[etiquetaDe(c), c.criterio, c.nombre].filter(Boolean).join(" · ")}
              className="block overflow-hidden rounded-lg border border-border bg-muted/30 text-left transition hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.url} alt={etiquetaDe(c)} className="aspect-[4/3] w-full object-cover" />
              <div className="truncate px-2 py-1 text-[11px] text-muted-foreground">{etiquetaDe(c)}</div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={abierta !== null} onOpenChange={(v) => !v && setAbierta(null)}>
        {actual && (
          <DialogContent
            aria-describedby={undefined}
            className="max-w-[calc(100%-1rem)] gap-0 p-0 sm:max-w-[min(95vw,72rem)]"
          >
            <DialogTitle className="sr-only">{etiquetaDe(actual)}</DialogTitle>

            <div className="relative flex items-center justify-center bg-muted/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={actual.url} alt={etiquetaDe(actual)} className="max-h-[80vh] w-auto max-w-full object-contain" />
              {navegable && (
                <>
                  <FlechaVisor lado="izquierda" onClick={() => mover(-1)} />
                  <FlechaVisor lado="derecha" onClick={() => mover(1)} />
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 text-xs text-muted-foreground">
              <span className="truncate">
                <span className="text-foreground">{etiquetaDe(actual)}</span>
                {actual.criterio && <> · <code>{actual.criterio}</code></>} · {actual.nombre}
              </span>
              <span className="flex items-center gap-3">
                {navegable && <span>{(abierta ?? 0) + 1} de {total}</span>}
                <a href={actual.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                  abrir original <ArrowSquareOut className="h-3 w-3" />
                </a>
              </span>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}

function FlechaVisor({ lado, onClick }: { lado: "izquierda" | "derecha"; onClick: () => void }) {
  const Icono = lado === "izquierda" ? CaretLeft : CaretRight
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={lado === "izquierda" ? "Captura anterior" : "Captura siguiente"}
      className={cn(
        "absolute top-1/2 -translate-y-1/2 rounded-full bg-background/90 p-2 text-foreground shadow-sm transition hover:bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
        lado === "izquierda" ? "left-2" : "right-2",
      )}
    >
      <Icono className="h-4 w-4" />
    </button>
  )
}
