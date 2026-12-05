import { NextResponse } from "next/server"
import { resolverAccesoSinContar } from "@/lib/public-result-access"
import { faseDiagnostico } from "@/lib/validador/estado-publico"

export const runtime = "nodejs"

// GET /api/resultado/{token}/estado — el pulso que consulta la pantalla de
// espera mientras Estocolmo valida. Público por el mismo token opaco del
// resultado; no cuenta aperturas (sondear no es leer) y no regresa el
// diagnóstico: cuando la fase es `validado`, el cliente recarga la página
// del resultado y es ella la que lo sirve.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const acceso = await resolverAccesoSinContar(token)
  if (!acceso?.lead_id || acceso.visita_externa_id) {
    return NextResponse.json({ error: "Enlace no válido" }, { status: 404 })
  }

  const fase = await faseDiagnostico(acceso.lead_id)
  const cuerpo =
    fase.fase === "validado"
      ? { fase: fase.fase, publicadoAt: fase.publicadoAt }
      : fase.fase === "validando"
        ? { fase: fase.fase, desde: fase.desde }
        : fase.fase === "provisional"
          ? { fase: fase.fase, motivo: fase.motivo }
          : { fase: fase.fase }

  return NextResponse.json(cuerpo, { headers: { "cache-control": "no-store" } })
}
