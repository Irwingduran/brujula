"use client"

import { useState } from "react"
import { UserCircle, Envelope, Ticket } from "@phosphor-icons/react"
import type { Cupon } from "@/lib/origen"
import { SolicitarLlamadaModal } from "./solicitar-llamada-modal"
import { EnviarPropuestaModal } from "./enviar-propuesta-modal"
import { DiagnosisExtensionChoiceModal } from "./diagnosis-extension-choice-modal"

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
  const [llamadaOpen, setLlamadaOpen] = useState(false)
  const [propuestaOpen, setPropuestaOpen] = useState(false)
  const [extensionChoiceOpen, setExtensionChoiceOpen] = useState(false)

  function openExtensionChoice() {
    if (resultToken) {
      void fetch("/api/result-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resultToken, event: "extension_cta_clicked" }),
      }).catch(() => {})
    }
    setExtensionChoiceOpen(true)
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
              onClick={() => setLlamadaOpen(true)}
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
            <p className="mt-1 text-sm text-muted-foreground">
              Sin compromiso · Respuesta automática
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => resultToken ? openExtensionChoice() : setLlamadaOpen(true)}
                className="inline-flex items-center justify-center rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-all hover:opacity-90"
              >
                ¿Quieres un diagnóstico más a fondo?
              </button>
              <button
                type="button"
                onClick={() => setPropuestaOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border-2 border-primary/30 bg-white px-6 py-3 text-sm font-semibold text-foreground transition-all hover:border-primary/50 hover:bg-primary/5"
              >
                <Envelope className="h-4 w-4" />
                Recibir propuesta completa por email
              </button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {resultToken
                ? "Responde hasta 7 preguntas más y recibe un análisis automático."
                : "Habla con un especialista para profundizar en tu caso."}
            </p>
          </div>
        </div>
      </div>

      {resultToken && (
        <DiagnosisExtensionChoiceModal
          open={extensionChoiceOpen}
          onClose={() => setExtensionChoiceOpen(false)}
          onRequestCall={() => setLlamadaOpen(true)}
          resultToken={resultToken}
        />
      )}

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