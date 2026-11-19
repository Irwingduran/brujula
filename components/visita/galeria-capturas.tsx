"use client"

import { useCallback, useEffect, useState } from "react"
import { CaretLeft, CaretRight } from "@phosphor-icons/react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { CapturaPublicada } from "@/lib/visitas/publicar"

/**
 * Las capturas de la publicación, con visor sobre la misma página.
 *
 * Aparte del visor del admin a propósito: aquí no se muestran claves de
 * criterio ni nombres de archivo, sólo lo que el negocio necesita leer. Y es
 * presentación pura — no lee ningún campo que el documento no traiga ya, así
 * que se puede rediseñar sin subir la versión de la publicación.
 */
export function GaleriaCapturas({ capturas }: { capturas: CapturaPublicada[] }) {
  const [abierta, setAbierta] = useState<number | null>(null)
  const total = capturas.length

  const mover = useCallback(
    (paso: number) => setAbierta((i) => (i === null ? null : (i + paso + total) % total)),
    [total],
  )

  useEffect(() => {
    if (abierta === null || total < 2) return
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") mover(-1)
      if (e.key === "ArrowRight") mover(1)
    }
    window.addEventListener("keydown", alTeclear)
    return () => window.removeEventListener("keydown", alTeclear)
  }, [abierta, total, mover])

  if (total === 0) return null
  const actual = abierta === null ? null : capturas[abierta]
  const etiqueta = (c: CapturaPublicada) => c.titulo ?? "Captura de la revisión"

  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {capturas.map((c, i) => (
          <button
            key={c.url}
            type="button"
            onClick={() => setAbierta(i)}
            className="block overflow-hidden rounded-lg border border-border bg-muted/30 text-left transition hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
          >
            {/* Pesan; se cargan al llegar a ellas. El proyecto tiene
                images.unoptimized, así que next/image no aportaría nada. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={c.url}
              alt={etiqueta(c)}
              loading="lazy"
              decoding="async"
              className="aspect-[4/3] w-full object-cover"
            />
            {c.titulo && <div className="truncate px-2 py-1 text-[11px] text-muted-foreground">{c.titulo}</div>}
          </button>
        ))}
      </div>

      <Dialog open={abierta !== null} onOpenChange={(v) => !v && setAbierta(null)}>
        {actual && (
          <DialogContent
            aria-describedby={undefined}
            className="max-w-[calc(100%-1rem)] gap-0 p-0 sm:max-w-[min(95vw,64rem)]"
          >
            <DialogTitle className="sr-only">{etiqueta(actual)}</DialogTitle>
            <div className="relative flex items-center justify-center bg-muted/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={actual.url} alt={etiqueta(actual)} className="max-h-[80vh] w-auto max-w-full object-contain" />
              {total > 1 && (
                <>
                  <Flecha lado="izquierda" onClick={() => mover(-1)} />
                  <Flecha lado="derecha" onClick={() => mover(1)} />
                </>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2 text-xs text-muted-foreground">
              <span className="truncate">{actual.titulo ?? "Captura de la revisión"}</span>
              {total > 1 && <span className="shrink-0">{(abierta ?? 0) + 1} de {total}</span>}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}

function Flecha({ lado, onClick }: { lado: "izquierda" | "derecha"; onClick: () => void }) {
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
