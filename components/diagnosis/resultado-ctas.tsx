"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { UserCircle, Envelope, Ticket, CalendarCheck, Sparkle } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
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

      <section className="rounded-xl border border-primary/20 bg-primary/5 p-5 sm:p-6">
        <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:gap-4 sm:text-left">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <UserCircle className="h-6 w-6 text-primary" />
          </div>
          <div className="mt-3 min-w-0 flex-1 sm:mt-0">
            <h3 className="font-sans text-lg font-bold text-foreground">
              ¿Quieres profundizar en tu diagnóstico?
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {ctaMessages[segmento] || ctaMessages.COLD}
            </p>

            {/* Tres caminos al mismo nivel; el diagnóstico a fondo sólo
                existe con enlace público (resultToken). */}
            <div className={cn("mt-4 grid gap-2", resultToken ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
              <Opcion
                destacada
                Icon={CalendarCheck}
                titulo="Llamada con un experto"
                detalle="20 minutos por videollamada, sin compromiso."
                onClick={openLlamada}
              />
              {resultToken && (
                <Opcion
                  Icon={Sparkle}
                  titulo={continuing ? "Abriendo..." : "Diagnóstico a fondo"}
                  detalle="Hasta 7 preguntas más y un análisis automático."
                  onClick={continueDiagnosis}
                  disabled={continuing}
                />
              )}
              <Opcion
                Icon={Envelope}
                titulo="Recibirlo por correo"
                detalle="El diagnóstico completo con la propuesta, en tu email."
                onClick={() => setPropuestaOpen(true)}
              />
            </div>
            {extensionError && <p className="mt-2 text-sm text-destructive">{extensionError}</p>}
          </div>
        </div>
      </section>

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

function Opcion({
  Icon,
  titulo,
  detalle,
  onClick,
  destacada,
  disabled,
}: {
  Icon: typeof CalendarCheck
  titulo: string
  detalle: string
  onClick: () => void
  destacada?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors disabled:opacity-60",
        destacada
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "border border-primary/25 bg-white text-foreground hover:border-primary/50 hover:bg-primary/5",
      )}
    >
      <Icon className={cn("h-5 w-5 shrink-0", destacada ? "text-primary-foreground" : "text-primary")} />
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-tight">{titulo}</span>
        <span className={cn("mt-0.5 block text-xs leading-snug", destacada ? "text-primary-foreground/80" : "text-muted-foreground")}>
          {detalle}
        </span>
      </span>
    </button>
  )
}
