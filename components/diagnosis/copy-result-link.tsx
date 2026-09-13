"use client"

import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { Copy, Check as CheckIcon } from "@phosphor-icons/react"

/**
 * PLAN-MEJORAS #5 — "Tu enlace" con botón de copiar.
 *
 * Antes vivía sólo en el paso 4 del wizard mientras se generaba el
 * diagnóstico; en cuanto el pipeline v2 terminaba, un redirect automático
 * llevaba a /resultado/<token> y la tarjeta desaparecía para siempre — el
 * usuario perdía la única oportunidad de copiar su enlace. Se comparte
 * aquí para que también viva en la página permanente del resultado.
 */
export function CopyResultLink({ token }: { token: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => setUrl(`${window.location.origin}/resultado/${token}`), [token])

  const [copied, setCopied] = useState(false)
  async function copyUrl() {
    if (!url) return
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
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!url) return null

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.1 }}
      className="glass-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tu enlace</p>
        <p className="truncate text-sm font-medium text-foreground">{url}</p>
      </div>
      <button
        type="button"
        onClick={copyUrl}
        className="flex shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-border bg-white px-4 py-2.5 text-sm font-semibold text-foreground transition-all hover:border-primary/50 hover:shadow-md"
      >
        {copied ? (
          <>
            <CheckIcon className="h-4 w-4 text-accent" weight="bold" />
            Copiado
          </>
        ) : (
          <>
            <Copy className="h-4 w-4" />
            Copiar enlace
          </>
        )}
      </button>
    </motion.div>
  )
}
