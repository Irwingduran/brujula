"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

interface ContextoChunk {
  vinculo: "exacto" | "aproximado" | "no_encontrado"
  industriaLabel: string
  segmento: string | null
  madurezDigital: number | null
  perfilRiesgo: string | null
  sintomaId?: string | null
  sintomaLabel?: string | null
  severidad?: number | null
  confianza?: string | null
  paso?: string | null
  urgencia?: string | null
}

interface Chunk {
  id: string
  contenido: string
  tipo: string
  industria: string
  leadId: string | null
  creadoEn: string
  feedback: string | null
  contexto: ContextoChunk
}

const TIPO_LABELS: Record<string, string> = {
  sintoma: "Síntoma",
  accion: "Paso del plan",
  historia: "Resumen del diagnóstico",
}

/**
 * De dónde salió el chunk. Sin esto la cola pedía aprobar una frase suelta:
 * el chunk guarda el texto anonimizado pero no a qué síntoma pertenecía, así
 * que el vínculo se reconstruye contra el diagnóstico del lead que lo originó.
 */
function ContextoDelChunk({ chunk }: { chunk: Chunk }) {
  const { contexto } = chunk

  if (contexto.vinculo === "no_encontrado") {
    return (
      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
        <p className="text-xs font-medium text-amber-800">
          No se pudo vincular con el diagnóstico original
        </p>
        <p className="mt-0.5 text-xs text-amber-700">
          Júzgalo sólo por el texto, o ábrelo en el lead para ver el diagnóstico completo.
        </p>
      </div>
    )
  }

  return (
    <div className="mt-3 rounded-lg border border-border/50 bg-muted/30 p-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="font-medium text-foreground">
          {TIPO_LABELS[chunk.tipo] ?? chunk.tipo}
          {contexto.sintomaLabel ? `: ${contexto.sintomaLabel}` : ""}
          {contexto.paso ? `: ${contexto.paso}` : ""}
        </span>
        {contexto.severidad != null && (
          <span className="text-muted-foreground">· severidad {contexto.severidad}/5</span>
        )}
        {contexto.confianza && (
          <span className="text-muted-foreground">· confianza {contexto.confianza}</span>
        )}
        {contexto.urgencia && (
          <span className="text-muted-foreground">· urgencia {contexto.urgencia}</span>
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span>{contexto.industriaLabel}</span>
        {contexto.madurezDigital != null && <span>· madurez {contexto.madurezDigital}/5</span>}
        {contexto.perfilRiesgo && <span>· riesgo {contexto.perfilRiesgo}</span>}
        {contexto.vinculo === "aproximado" && (
          <span className="text-amber-700">· vínculo aproximado (el texto fue anonimizado)</span>
        )}
      </div>
      {contexto.sintomaId && (
        <p className="mt-1 font-mono text-[11px] text-muted-foreground/80">{contexto.sintomaId}</p>
      )}
    </div>
  )
}

export function ReviewQueue() {
  const { data, isLoading, mutate } = useSWR<{ chunks: Chunk[]; total: number }>(
    "/api/admin/knowledge/review",
    fetcher
  )
  const [processing, setProcessing] = useState<string | null>(null)

  const handleReview = async (id: string, aprobado: boolean) => {
    setProcessing(id)
    try {
      await fetch(`/api/admin/knowledge/review/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aprobado }),
      })
      mutate()
    } finally {
      setProcessing(null)
    }
  }

  const chunks = data?.chunks ?? []
  const total = data?.total ?? 0

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-xl bg-muted/30" />
        ))}
      </div>
    )
  }

  if (chunks.length === 0) {
    return (
      <div className="rounded-xl border border-border/50 bg-card p-12 text-center">
        <p className="text-sm text-muted-foreground">No hay chunks pendientes de revisión</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Los chunks auto-generados aparecerán aquí cuando el loop de auto-mejora esté activo
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        {total} pendientes · mostrando {chunks.length}
      </p>

      {chunks.map((chunk) => (
        <div key={chunk.id} className="rounded-xl border border-border/50 bg-card p-4">
          <p className="text-sm text-foreground leading-relaxed">{chunk.contenido}</p>

          <ContextoDelChunk chunk={chunk} />

          {chunk.feedback === "negativo" && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              El prospecto marcó este diagnóstico como no útil. Aprobarlo lo rechazará de todos modos.
            </p>
          )}
          {chunk.feedback === "positivo" && (
            <p className="mt-3 text-xs text-emerald-700">El prospecto marcó este diagnóstico como útil.</p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleReview(chunk.id, true)}
              disabled={processing === chunk.id}
              className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-200 disabled:opacity-50 transition-colors"
            >
              Aprobar
            </button>
            <button
              onClick={() => handleReview(chunk.id, false)}
              disabled={processing === chunk.id}
              className="rounded-lg bg-red-100 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-200 disabled:opacity-50 transition-colors"
            >
              Rechazar
            </button>
            {chunk.leadId && (
              <Link
                href={`/admin/leads/${chunk.leadId}`}
                className="ml-auto text-xs font-medium text-primary hover:underline"
              >
                Ver diagnóstico original →
              </Link>
            )}
            <span className="text-xs text-muted-foreground">
              {new Date(chunk.creadoEn).toLocaleDateString("es-MX")}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
