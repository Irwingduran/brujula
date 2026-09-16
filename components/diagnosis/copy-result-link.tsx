"use client"

import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { Copy, Check as CheckIcon } from "@phosphor-icons/react"

/**
 * Red de seguridad para cuando el correo con el diagnóstico no salió.
 *
 * El camino normal es el correo: lleva el botón a /resultado/<token> y es
 * donde la persona espera encontrarlo después. Exhibir la URL en pantalla
 * era redundante y se decidió quitarlo. Esta tarjeta sólo aparece cuando el
 * envío falló, para que la página que está viendo no sea la única copia.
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
      role="status"
      className="glass-card flex flex-col gap-3 rounded-2xl border-l-4 border-l-amber-500 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">No pudimos enviarlo a tu correo</p>
        <p className="mt-0.5 text-sm text-muted-foreground">Guarda esta página: es tu enlace para volver al diagnóstico.</p>
        <p className="mt-1 truncate text-xs text-muted-foreground">{url}</p>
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
