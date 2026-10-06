"use client"

import { useEffect, useRef, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ArrowSquareOut, CalendarCheck, CheckCircle, Phone } from "@phosphor-icons/react"
import { AGENDA_URL, agendaEmbedUrl } from "@/lib/agenda"
import { AvisoPrivacidadLink } from "@/components/shared/aviso-privacidad-link"
import { TEXTOS_PRIVACIDAD } from "@/lib/privacidad"

interface Props {
  leadId: string
  telefono?: string | null
  open: boolean
  onClose: () => void
  source?: "extension_choice"
}

/**
 * Con calendario configurado la persona elige su horario ahí mismo; si no,
 * se le pide la disponibilidad en texto libre y se coordina a mano.
 */
export function SolicitarLlamadaModal(props: Props) {
  return AGENDA_URL
    ? <AgendaCalendarioModal {...props} agendaUrl={AGENDA_URL} />
    : <SolicitudPorTextoModal {...props} />
}

function AgendaCalendarioModal({ leadId, open, onClose, source, agendaUrl }: Props & { agendaUrl: string }) {
  // El iframe de Google no avisa cuando la cita se confirma: se registra al
  // abrir, una sola vez por visita, y la cita real queda en Google Calendar.
  const registradoRef = useRef(false)
  useEffect(() => {
    if (!open || registradoRef.current) return
    registradoRef.current = true
    void fetch(`/api/leads/${leadId}/solicitar-llamada`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ via: "calendario", source }),
    }).catch(() => {})
  }, [open, leadId, source])

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
            <CalendarCheck className="h-5 w-5 text-primary" />
          </div>
          <DialogTitle className="mt-2">Agenda tu sesión</DialogTitle>
          <DialogDescription>
            Elige el día y la hora que te acomoden. La invitación con el enlace de la videollamada te llega a tu correo.
          </DialogDescription>
        </DialogHeader>

        <iframe
          src={agendaEmbedUrl(agendaUrl)}
          title="Calendario para agendar tu sesión"
          className="h-[65vh] min-h-[420px] w-full rounded-lg border border-border bg-white"
        />

        <a
          href={agendaUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ArrowSquareOut className="h-4 w-4" />
          ¿No carga el calendario? Ábrelo en una pestaña nueva
        </a>
      </DialogContent>
    </Dialog>
  )
}

function SolicitudPorTextoModal({ leadId, telefono, open, onClose, source }: Props) {
  const [preferencia, setPreferencia] = useState("")
  const [telefonoEdit, setTelefonoEdit] = useState(telefono ?? "")
  const [enviando, setEnviando] = useState(false)
  const [exito, setExito] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = async () => {
    if (!preferencia.trim()) return
    setEnviando(true)
    setError("")

    try {
      const res = await fetch(`/api/leads/${leadId}/solicitar-llamada`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferencia_horaria: preferencia.trim(),
          telefono: telefonoEdit.trim() || undefined,
          source,
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Error al solicitar llamada")
      }

      setExito(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Algo salió mal. Intenta de nuevo.")
    } finally {
      setEnviando(false)
    }
  }

  const handleClose = () => {
    setPreferencia("")
    setTelefonoEdit(telefono ?? "")
    setEnviando(false)
    setExito(false)
    setError("")
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose() }}>
      <DialogContent className="sm:max-w-md">
        {exito ? (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-100">
              <CheckCircle className="h-8 w-8 text-green-600" weight="fill" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-foreground">¡Listo!</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {telefonoEdit
                ? `Te contactaremos en menos de 24h al ${telefonoEdit}. `
                : "Te contactaremos en menos de 24h. "}
              Un especialista revisará tu diagnóstico antes de llamarte.
            </p>
          </div>
        ) : (
          <>
            <DialogHeader>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                <Phone className="h-5 w-5 text-primary" />
              </div>
              <DialogTitle className="mt-2">¿Cuándo te llamamos?</DialogTitle>
              <DialogDescription>
                Dinos tu disponibilidad y te contactamos sin compromiso.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">
                  Días y horarios en los que prefieres que te llamemos
                </label>
                <textarea
                  value={preferencia}
                  onChange={(e) => setPreferencia(e.target.value)}
                  placeholder="Ej: Martes o jueves por la tarde, después de las 3pm"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                  rows={3}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">
                  Teléfono de contacto (opcional)
                </label>
                <input
                  type="tel"
                  value={telefonoEdit}
                  onChange={(e) => setTelefonoEdit(e.target.value)}
                  placeholder="+52 55 1234 5678"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
                {/* FORM-010: el teléfono es el único dato que se pide fuera del wizard */}
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {TEXTOS_PRIVACIDAD.antesDelEnlace} <AvisoPrivacidadLink>aviso de privacidad</AvisoPrivacidadLink>
                </p>
              </div>

              {error && (
                <p className="text-sm text-red-600">{error}</p>
              )}

              <div className="flex gap-3">
                <button
                  onClick={handleClose}
                  className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={enviando || !preferencia.trim()}
                  className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {enviando ? "Enviando..." : "Solicitar llamada"}
                </button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
