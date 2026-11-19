"use client"

import { useActionState, useState } from "react"
import { Copy, Check, LinkSimple } from "@phosphor-icons/react"
import { SubmitButton } from "@/components/admin/submit-button"

/**
 * Enlace del diagnóstico para el negocio.
 *
 * El enlace se muestra aquí y no en el aviso de la página porque el token sólo
 * se conoce en el momento de acuñarlo: de la base sólo se puede leer su hash.
 * Y por eso tampoco viaja en la URL del admin — acabaría en el historial del
 * navegador y en los logs del servidor.
 */

export interface EstadoCompartir {
  url?: string
  publicada?: boolean
  error?: string
}

export function CompartirVisita({
  id,
  accion,
}: {
  id: string
  accion: (estado: EstadoCompartir, formData: FormData) => Promise<EstadoCompartir>
}) {
  const [estado, ejecutar] = useActionState(accion, {})
  const [copiado, setCopiado] = useState(false)

  async function copiar(url: string) {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      // Contextos sin permiso de portapapeles (http local, algunos webviews).
      const el = document.createElement("textarea")
      el.value = url
      el.style.position = "fixed"
      el.style.opacity = "0"
      document.body.appendChild(el)
      el.select()
      document.execCommand("copy")
      document.body.removeChild(el)
    }
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  return (
    <div className="mt-3">
      <form action={ejecutar}>
        <input type="hidden" name="id" value={id} />
        <SubmitButton variant="ghost" pendingLabel="Armando enlace…">
          <LinkSimple className="h-4 w-4" /> Enlace para el negocio
        </SubmitButton>
      </form>

      {estado.error && <p className="mt-2 text-xs text-rose-700">{estado.error}</p>}

      {estado.url && (
        <div className="mt-2 rounded-lg border border-border bg-muted/30 p-3">
          {estado.publicada && (
            <p className="text-xs text-emerald-700">Diagnóstico publicado: el documento quedó congelado.</p>
          )}
          <p className="mt-0.5 break-all text-xs text-muted-foreground">{estado.url}</p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => copiar(estado.url!)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-primary/50"
            >
              {copiado ? <><Check className="h-3.5 w-3.5 text-emerald-600" weight="bold" /> Copiado</> : <><Copy className="h-3.5 w-3.5" /> Copiar</>}
            </button>
            {/* La vista previa va por el admin y no por el enlace real: abrir
                el enlace para revisarlo contaría como la primera apertura del
                negocio y echaría a perder la medición. */}
            <a
              href={`/admin/visitas/${id}/preview`}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-primary hover:underline"
            >
              verlo como lo verá el negocio
            </a>
          </div>
        </div>
      )}

      <p className="mt-1 text-xs text-muted-foreground">
        Cada vez acuña un enlace nuevo; los anteriores siguen sirviendo y ninguno caduca. El enlace sólo se puede ver
        ahora: después queda guardado únicamente su hash.
      </p>
    </div>
  )
}
