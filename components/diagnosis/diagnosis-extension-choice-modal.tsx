"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, Calendar, Sparkle } from "@phosphor-icons/react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export function DiagnosisExtensionChoiceModal({
  open,
  onClose,
  onRequestCall,
  resultToken,
}: {
  open: boolean
  onClose: () => void
  onRequestCall: () => void
  resultToken: string
}) {
  const router = useRouter()
  const [continuing, setContinuing] = useState(false)
  const [error, setError] = useState("")

  const track = useCallback(async (event: "extension_choice_opened" | "extension_choice_call" | "extension_choice_dismissed") => {
    await fetch("/api/result-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: resultToken, event }),
    }).catch(() => {})
  }, [resultToken])

  useEffect(() => {
    if (open) void track("extension_choice_opened")
  }, [open, track])

  async function continueDiagnosis() {
    setContinuing(true)
    setError("")
    try {
      const response = await fetch("/api/result-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resultToken }),
      })
      if (!response.ok) throw new Error("No pudimos validar tu enlace.")
      router.push("/diagnostico-extendido")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No pudimos continuar. Inténtalo de nuevo.")
      setContinuing(false)
    }
  }

  function requestCall() {
    void track("extension_choice_call")
    onClose()
    onRequestCall()
  }

  function dismissChoice() {
    void track("extension_choice_dismissed")
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) dismissChoice() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
            <Sparkle className="h-5 w-5 text-primary" />
          </div>
          <DialogTitle className="mt-2">Profundiza en tu diagnóstico</DialogTitle>
          <DialogDescription>
            Puedes responder hasta 7 preguntas adicionales sobre tu operación. Es gratuito, automático y puedes retomarlo durante 30 días.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <button type="button" onClick={continueDiagnosis} disabled={continuing} className="flex w-full items-center justify-between rounded-lg bg-primary px-4 py-3 text-left text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60">
            <span>Continuar mi diagnóstico</span><ArrowRight className="h-4 w-4" />
          </button>
          <button type="button" onClick={requestCall} className="flex w-full items-center justify-between rounded-lg border border-border px-4 py-3 text-left text-sm font-semibold text-foreground transition-colors hover:bg-muted">
            <span>Hablar con un especialista</span><Calendar className="h-4 w-4" />
          </button>
          <button type="button" onClick={dismissChoice} className="w-full py-2 text-sm text-muted-foreground hover:text-foreground">Ahora no</button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
      </DialogContent>
    </Dialog>
  )
}
