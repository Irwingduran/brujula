"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { UserCircle, Envelope, Ticket, CalendarCheck, Sparkle } from "@phosphor-icons/react"
import type { Cupon } from "@/lib/origen"
import type { ExtensionEventType } from "@/lib/diagnosis-extension/analytics"
import { SolicitarLlamadaModal } from "./solicitar-llamada-modal"
import { EnviarPropuestaModal } from "./enviar-propuesta-modal"

interface Props {
  leadId: string
  email: string
  telefono?: string | null
  segmento: string
  ctaMessages: Record<string, string>
  resultToken?: string | null
  /** Cupón vigente con el que llegó el lead (ver lib/origen.ts); muestra su beneficio. */
  cupon?: Cupon | null
}

export function ResultadoCTAs({ leadId, email, telefono, segmento, ctaMessages, resultToken, cupon }: Props) {
  const router = useRouter()
  const [llamadaOpen, setLlamadaOpen] = useState(false)
  const [propuestaOpen, setPropuestaOpen] = useState(false)
  const [continuing, setContinuing] = useState(false)
  const [extensionError, setExtensionError] = useState("")

  function track(event: ExtensionEventType) {
    if (!resultToken) return
    void fetch("/api/result-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: resultToken, event }),
    }).catch(() => {})
  }

  function openLlamada() {
    track("extension_choice_call")
    setLlamadaOpen(true)
  }

  // Canjea el enlace por la cookie de la extensión (registra
  // extension_choice_continue en el servidor) y entra al cuestionario.
  async function continueDiagnosis() {
    if (!resultToken) return
    track("extension_cta_clicked")
    setContinuing(true)
    setExtensionError("")
    try {
      const response = await fetch("/api/result-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resultToken }),
      })
      if (!response.ok) throw new Error("No pudimos validar tu enlace.")
      router.push("/diagnostico-extendido")
    } catch (cause) {
      setExtensionError(cause instanceof Error ? cause.message : "No pudimos continuar. Inténtalo de nuevo.")
      setContinuing(false)
    }
  }

  return (
    <>
      {cupon && (
        <div className="mb-4 rounded-xl border-2 border-dashed border-primary/40 bg-white p-5">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Ticket className="h-6 w-6 text-primary" weight="fill" />
            </div>
            <div className="flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Cupón {cupon.codigo} activo · {cupon.campana}
              </p>
              <h3 className="mt-1 font-sans text-lg font-bold text-foreground">{cupon.beneficio}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{cupon.detalle}</p>
            </div>
            <button
              type="button"
              onClick={openLlamada}
              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-all hover:opacity-90"
            >
              Agendar mi sesión
            </button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-primary/20 bg-primary/5 p-6">
        <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:gap-5 sm:text-left">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <UserCircle className="h-8 w-8 text-primary" />
          </div>
          <div className="mt-4 sm:mt-0">
            <h3 className="font-sans text-lg font-bold text-foreground">
              ¿Quieres profundizar en tu diagnóstico?
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {ctaMessages[segmento] || ctaMessages.COLD}
            </p>
            {/* Tres caminos al mismo nivel; el diagnóstico a fondo sólo
                existe con enlace público (resultToken). */}
            <div className={`mt-5 grid gap-3 ${resultToken ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
              <button
                type="button"
                onClick={openLlamada}
                className="flex flex-col items-start gap-1.5 rounded-lg bg-primary p-4 text-left transition-all hover:opacity-90"
              >
                <CalendarCheck className="h-5 w-5 text-primary-foreground" />
                <span className="text-sm font-semibold text-primary-foreground">Llamada con un experto</span>
                <span className="text-xs text-primary-foreground/80">20 minutos por videollamada, sin compromiso.</span>
              </button>
              {resultToken && (
                <button
                  type="button"
                  onClick={continueDiagnosis}
                  disabled={continuing}
                  className="flex flex-col items-start gap-1.5 rounded-lg border-2 border-primary/30 bg-white p-4 text-left transition-all hover:border-primary/50 hover:bg-primary/5 disabled:opacity-60"
                >
                  <Sparkle className="h-5 w-5 text-primary" />
                  <span className="text-sm font-semibold text-foreground">{continuing ? "Abriendo..." : "Diagnóstico a fondo"}</span>
                  <span className="text-xs text-muted-foreground">Hasta 7 preguntas más y un análisis automático.</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setPropuestaOpen(true)}
                className="flex flex-col items-start gap-1.5 rounded-lg border-2 border-primary/30 bg-white p-4 text-left transition-all hover:border-primary/50 hover:bg-primary/5"
              >
                <Envelope className="h-5 w-5 text-primary" />
                <span className="text-sm font-semibold text-foreground">Recibirlo por correo</span>
                <span className="text-xs text-muted-foreground">El diagnóstico completo con la propuesta, en tu email.</span>
              </button>
            </div>
            {extensionError && <p className="mt-2 text-sm text-destructive">{extensionError}</p>}
          </div>
        </div>
      </div>

      <SolicitarLlamadaModal
        leadId={leadId}
        telefono={telefono}
        open={llamadaOpen}
        onClose={() => setLlamadaOpen(false)}
        source={resultToken ? "extension_choice" : undefined}
      />

      <EnviarPropuestaModal
        leadId={leadId}
        email={email}
        open={propuestaOpen}
        onClose={() => setPropuestaOpen(false)}
        source="result_primary_cta"
      />
    </>
  )
}